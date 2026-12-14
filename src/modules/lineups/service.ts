import "server-only";
import {FlexSynergyService} from "./flex";
import {sharedMatchReport} from "@/engines/lineup/shared-report";
import {sharedReportSchema} from "@/engines/lineup/shared-snapshot";
import {evidenceDigest} from "@/lib/evidence-digest";
import {scoringWeights,dimensions,objectives,styleAxes} from "@/config/lineup";
import {calculateProfiles} from "@/engines/player/profile";
import {loadGames} from "@/modules/analytics/service";
import {byKey} from "@/engines/player/math";
import {matchWindow} from "@/config/match-window";
import { randomUUID } from "node:crypto";
import { type z } from "zod";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { roles } from "@/config/player-analytics";
import type { Objective } from "@/config/lineup";
import { generate, lockProblem } from "@/engines/lineup/generate";
import { contextSchema, optionSchema, confirmationSchema } from "@/engines/lineup/types";
import { preparationTournament } from "@/modules/tournaments/service";
import { tournamentContext } from "@/modules/tournaments/contracts";
import { ApiError,validate } from "@/lib/api";
import { activeRoster, homeTeam, loadContext, savePairs } from "./evidence";
import {flexConfirmInput} from "./contracts";
import type { Filters, generationInput, preparationInput } from "./contracts";
const missing = () => new ApiError(404, "NOT_FOUND", "Không tìm thấy tài nguyên trong đội của bạn.");
const conflict = () => new ApiError(409, "STALE_REVISION", "Hồ sơ đã thay đổi. Hãy tải lại trước khi tiếp tục.");
type Tx = Prisma.TransactionClient;
async function readPreparation(tx: Tx, ownerId: string, id: string) {
  const prep = await tx.matchupPreparation.findFirst({ where: { id, ownerId } });
  if (!prep) throw missing();
  return prep;
}
async function lockPreparation(tx: Tx, ownerId: string, id: string) {
  const { teamId } = await readPreparation(tx, ownerId, id);
  // All roster mutations take the same team lock. Always acquire team before preparation.
  await tx.$queryRaw`SELECT id FROM teams WHERE id=${teamId}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM matchup_preparations WHERE id=${id}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE`;
  return readPreparation(tx, ownerId, id);
}
export class LineupService {
  constructor(private db: PrismaClient) {}
  matrix(ownerId: string, teamId: string, filters: Filters, playerIds?: string[]) {
    return this.db.$transaction((tx) => loadContext(tx, ownerId, teamId, filters, {}, playerIds), {
      isolationLevel: "RepeatableRead",
      timeout: 30000,
    });
  }
  list(ownerId: string, teamId: string) {
    return this.db.matchupPreparation.findMany({
      where: { ownerId, teamId },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      select: {
        id: true,
        createdAt: true,
        revision: true,
        selectedId: true,
        opponent: { select: { name: true } },
      },
    });
  }
  create(ownerId: string, input: z.infer<typeof preparationInput>) {
    return this.db.$transaction(async (tx) => {
      const tournament = await preparationTournament(tx, ownerId, input.teamId, input.opponentId, input.tournamentId);
      await homeTeam(tx, ownerId, input.teamId);
      return tx.matchupPreparation.create({ data: { ownerId, teamId: input.teamId, opponentId: input.opponentId, ...tournament }, select: { id: true, revision: true } });
    });
  }
  read(ownerId: string, id: string) {
    return this.db.$transaction(
      async (tx) => {
        const p = await readPreparation(tx, ownerId, id);
        const confirmation = p.confirmation ? confirmationSchema.parse(p.confirmation) : null;
        const options = await tx.lineupOption.findMany({
          where: { preparationId: id, ownerId },
          orderBy: { key: "asc" },
          select: { id: true, outcome: true },
        });
        return {
          id: p.id,
          tournament: p.tournamentContext ? tournamentContext.parse(p.tournamentContext) : null,
          teamId: p.teamId,
          opponentId: p.opponentId,
          scoutingId: p.scoutingId,
          revision: p.revision,
          selectedId: p.selectedId,
          reason: p.reason,
          context: p.context ? contextSchema.parse(p.context) : null,
          confirmation,
          options: options.map((o) => ({
            ...(confirmation?.optionId === o.id ? confirmation.option : optionSchema.parse(o.outcome)),
            id: o.id,
          })),
        };
      },
      { isolationLevel: "RepeatableRead", timeout: 30000 },
    );
  }
  async generate(ownerId: string, id: string, input: z.infer<typeof generationInput>) {
    try {
      return await this.db.$transaction(
        async (tx) => {
          const p = await lockPreparation(tx, ownerId, id);
          if (p.selectedId || input.expectedRevision !== p.revision) throw conflict();
          if (!p.tournamentContext) throw new ApiError(409,"LEGACY_PREPARATION","Hồ sơ lịch sử chỉ để xem. Tạo hồ sơ theo giải để tiếp tục.");
          const ctx = await loadContext(
            tx,
            ownerId,
            p.teamId,
            { source: input.source, patch: input.patch },
            input.locks,
            p.tournamentContext ? tournamentContext.parse(p.tournamentContext).home.roster.map((r) => r.playerId) : undefined,
          );
          if (p.tournamentContext) {
            const registered = tournamentContext.parse(p.tournamentContext).home.roster;
            if (registered.some((r) => !ctx.members.some((m) => m.id === r.playerId && m.membershipId === r.membershipId && m.primaryRole === r.primaryRole && m.eligibleRoles.length === r.eligibleRoles.length && m.eligibleRoles.every((role) => r.eligibleRoles.includes(role)))))
              throw new ApiError(409, "REGISTRATION_CHANGED", "Danh sách dự giải đã đổi vai trò hoặc thành viên. Tạo lại hồ sơ từ đăng ký mới.");
          }
          if (ctx.members.length !== 6)
            throw new ApiError(409, "HOME_ROSTER_SIZE", "Cần đủ sáu cầu thủ đang hoạt động.");
          if (Object.values(input.locks).some((pid) => !ctx.members.some((m) => m.id === pid))) throw missing();
          const result = generate(ctx),
            revision = p.revision + 1;
          const options = result.options.map((o) => ({
            id: randomUUID(),
            ownerId,
            preparationId: id,
            revision,
            key: o.key,
            outcome: optionSchema.parse(o),
          }));
          await savePairs(tx, ownerId, ctx);
          await tx.lineupOption.deleteMany({ where: { ownerId, preparationId: id } });
          if (options.length) {
            await tx.lineupOption.createMany({ data: options });
            const rows = options.flatMap((o) =>
              [
                ...roles.map((role) => ({ role, playerId: o.outcome.starters[role] })),
                { role: null, playerId: o.outcome.bench },
              ].map((m) => ({ ...m, ownerId, optionId: o.id })),
            );
            await tx.lineupMember.createMany({ data: rows });
          }
          await tx.matchupPreparation.update({
            where: { id, ownerId },
            data: { context: ctx, revision, reason: result.reason },
          });
          return { revision, count: options.length, reason: result.reason };
        },
        { isolationLevel: "RepeatableRead", timeout: 45000 },
      );
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        const adapter = e.meta?.driverAdapterError as { cause?: { originalCode?: string } } | undefined;
        if (e.code === "P2034" || (e.code === "P2010" && adapter?.cause?.originalCode === "40001"))
          throw conflict();
      }
      throw e;
    }
  }
  async confirmFlex(ownerId:string,id:string,input:z.infer<typeof flexConfirmInput>){
   input=validate(flexConfirmInput,input);
   try{
    return await this.db.$transaction(async tx=>{
     const p=await lockPreparation(tx,ownerId,id);
     if(p.selectedId){
      const saved=confirmationSchema.parse(p.confirmation);
      if(saved.basis==="FLEX"&&[p.revision,p.revision-1].includes(input.expectedRevision)&&
       input.evidenceDigest===await evidenceDigest(saved.flexEvidence)&&
       input.asOf===saved.asOf&&input.source===saved.source&&input.patch===saved.patch&&
       input.exactRoles===saved.flexEvidence?.exactRoles&&input.coachNote===saved.coachNote&&
       input.assignments.every(a=>saved.option.starters[a.role]===a.id))return saved;
      throw conflict();
     }
     if(input.expectedRevision!==p.revision)throw conflict();
     if(!p.tournamentContext)throw new ApiError(409,"LEGACY_PREPARATION","Tạo hồ sơ theo giải để chốt đội hình.");
     const cutoff=new Date(input.asOf);
     if(!Number.isFinite(cutoff.getTime())||cutoff.getTime()>Date.now())throw new ApiError(422,"INVALID_CUTOFF","Thời gian phân tích chưa hợp lệ.");
     const ctx=await new FlexSynergyService(this.db).readInTransaction(tx,ownerId,p.teamId,input,id,cutoff);
     if(ctx.members.length!==6)throw new ApiError(409,"HOME_ROSTER_SIZE","Cần đủ sáu tuyển thủ đã đăng ký.");
     if(input.assignments.some(a=>!ctx.members.some(m=>m.id===a.id&&m.eligibleRoles.includes(a.role))))
      throw new ApiError(422,"INVALID_ASSIGNMENT","Cầu thủ hoặc vai trò không thuộc danh sách đăng ký.");
     const report=sharedReportSchema.parse(sharedMatchReport(ctx,input.assignments,input.exactRoles));
     if(await evidenceDigest(report)!==input.evidenceDigest)throw new ApiError(409,"EVIDENCE_CHANGED","Dữ liệu đã thay đổi. Phân tích lại trước khi chốt.");
     if(!report.games&&!input.coachNote)throw new ApiError(422,"COACH_NOTE_REQUIRED","Chưa có trận chung của cả5 người. HLV cần ghi lý do quyết định.");
     const bench=ctx.members.find(m=>!input.assignments.some(a=>a.id===m.id))!;
     // Fresh440 profiles support tactics/champion advice; they never replace shared-match evidence.
     for(const member of ctx.members){
      const games=await loadGames(tx,ownerId,member.id,{source:input.source,patch:input.patch,queueId:440,limit:matchWindow},cutoff);
      for(const profile of calculateProfiles(games,{source:input.source,patch:input.patch,queueId:440,limit:matchWindow},ctx.asOf)){
       if(!member.eligibleRoles.includes(profile.role))continue;
       member.profiles[profile.role]={asOf:profile.asOf,version:profile.version,matchIds:profile.history.map(g=>g.id),
        sample:profile.sample,valid:profile.valid,coverage:profile.coverage,confidence:profile.confidence,limit:profile.limit,patch:profile.patch,
        performance:profile.performance,consistency:profile.consistency,mid:profile.phases.mid,
        championPool:profile.pool.map(({id,name,games})=>({id,name,games})),
        signals:byKey(styleAxes,axis=>axis==="early"||axis==="late"?profile.phases[axis]:profile.radar[axis])};
      }
     }
     const starters=Object.fromEntries(input.assignments.map(a=>[a.role,a.id])),revision=p.revision+1,optionId=randomUUID();
     const unavailable={score:null,coverage:0};
     const option=optionSchema.parse({key:"FLEX_COACH",starters,bench:bench.id,
      dimensions:Object.fromEntries(dimensions.map(d=>[d,unavailable])),late:unavailable,
      ratings:Object.fromEntries(objectives.map(o=>[o,unavailable])),observedPairs:0,
      profileCount:input.assignments.filter(a=>ctx.members.find(m=>m.id===a.id)?.profiles[a.role]?.performance!=null).length,
      confidence:report.confidence,pairKeys:[]});
     const context=contextSchema.parse({version:"lineup-flex-1.0.0",weights:scoringWeights,asOf:ctx.asOf,source:input.source,patch:input.patch,
      queue:440,limit:matchWindow,members:ctx.members,pairs:{},locks:{...starters,BENCH:bench.id}});
     const confirmation=confirmationSchema.parse({...context,basis:"FLEX",flexEvidence:report,coachNote:input.coachNote,
      confirmedAt:new Date().toISOString(),revision,optionId,preparationId:id,teamId:p.teamId,opponentId:p.opponentId,
      objective:"DEFAULT",option,pairs:[]});
     await tx.lineupOption.deleteMany({where:{ownerId,preparationId:id}});
     await tx.lineupOption.create({data:{id:optionId,ownerId,preparationId:id,revision,key:option.key,outcome:option}});
     await tx.lineupMember.createMany({data:[...input.assignments.map(a=>({ownerId,optionId,playerId:a.id,role:a.role})),
      {ownerId,optionId,playerId:bench.id,role:null}]});
     await tx.matchupPreparation.update({where:{id,ownerId},data:{revision,context,confirmation,selectedId:optionId,reason:null}});
     return confirmation;
    },{isolationLevel:"RepeatableRead",timeout:45000});
   }catch(error){
    if(error instanceof Prisma.PrismaClientKnownRequestError&&(error.code==="P2034"||
     error.code==="P2010"&&(error.meta?.driverAdapterError as {cause?:{originalCode?:string}})?.cause?.originalCode==="40001"))throw conflict();
    throw error;
   }
  }
  confirm(ownerId: string, optionId: string, expectedRevision: number, objective: Objective = "DEFAULT") {
    return this.db.$transaction(
      async (tx) => {
        const row = await tx.lineupOption.findFirst({
          where: { id: optionId, ownerId },
          select: { preparationId: true },
        });
        if (!row) throw missing();
        const p = await lockPreparation(tx, ownerId, row.preparationId);
        if (
          p.selectedId === optionId &&
          (expectedRevision === p.revision || expectedRevision === p.revision - 1)
        ) {
          const saved = confirmationSchema.parse(p.confirmation);
          if (saved.objective !== objective) throw conflict();
          return saved;
        }
        if (p.selectedId || p.revision !== expectedRevision) throw conflict();
        const record = await tx.lineupOption.findFirst({
          where: { id: optionId, ownerId, preparationId: p.id, revision: p.revision },
          include: { members: true },
        });
        if (!record) throw conflict();
        const ctx = contextSchema.parse(p.context),
          option = optionSchema.parse(record.outcome),
          active = await activeRoster(tx, ownerId, p.teamId, p.tournamentContext ? tournamentContext.parse(p.tournamentContext).home.roster.map((r) => r.playerId) : undefined);
        if(ctx.limit>matchWindow || ctx.members.some(m=>Object.values(m.profiles).some(p=>p && p.limit>matchWindow)))
          throw new ApiError(409,"WINDOW_CHANGED","Sinh lại phương án đội hình theo tối đa 20 trận trước khi xác nhận.");
        const sameRoster =
          active.length === 6 &&
          ctx.members.length === 6 &&
          active.every((r) =>
            ctx.members.some(
              (m) =>
                m.id === r.playerId &&
                m.membershipId === r.id &&
                m.primaryRole === r.primaryRole &&
                m.eligibleRoles.length === r.eligibleRoles.length &&
                m.eligibleRoles.every((role) => r.eligibleRoles.includes(role)),
            ),
          );
        const assignment = { ...option.starters, BENCH: option.bench };
        if (
          !sameRoster ||
          lockProblem(ctx.members, assignment) ||
          Object.entries(ctx.locks).some(([slot, id]) => assignment[slot as keyof typeof assignment] !== id) ||
          record.members.length !== 6 ||
          record.members.some((m) => m.playerId !== assignment[m.role ?? "BENCH"])
        )
          throw new ApiError(
            409,
            "ROSTER_CHANGED",
            "Roster hoặc vai trò đã thay đổi. Hãy sinh lại các phương án.",
          );
        const confirmation = confirmationSchema.parse({
          ...ctx,
          confirmedAt: new Date().toISOString(),
          revision: p.revision,
          optionId,
          preparationId: p.id,
          objective,
          teamId: p.teamId,
          opponentId: p.opponentId,
          option,
          pairs: option.pairKeys.map((k) => ctx.pairs[k]),
        });
        await tx.matchupPreparation.update({
          where: { id: p.id, ownerId },
          data: { revision: { increment: 1 }, selectedId: optionId, confirmation },
        });
        return confirmation;
      },
      { isolationLevel: "ReadCommitted", timeout: 30000 },
    );
  }
}
export type PreparationView = Awaited<ReturnType<LineupService["read"]>>;
