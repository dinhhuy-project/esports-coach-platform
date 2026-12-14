import {matchWindow} from "@/config/match-window";
import "server-only";
import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient, type SyncJob } from "@/generated/prisma/client";
import { ApiError } from "@/lib/api";
import { RiotClient, type SyncSource } from "@/integrations/riot/client";
import { normalizeMatch, normalizeTimeline, routing, soloQueue, storedRank, SyncFault } from "@/integrations/riot/contracts";
import { databaseRateGate } from "@/integrations/riot/rate";
import { checkpointSchema, initialCheckpoint, type Checkpoint } from "./checkpoint";
import { persistMatch, saveCatalog } from "./matches";

const liveStatuses = ["PENDING", "RUNNING", "PAUSED"] as const;
const leaseMs = 120000;
const batchSize = 2;
const identityFields = { gameName: true, tagLine: true, platform: true } as const;
const jobMissing = () => new ApiError(404, "JOB_NOT_FOUND", "Không tìm thấy lần đồng bộ.");
const lostLease = () => new ApiError(409, "LEASE_LOST", "Lô này đã hết lượt xử lý. Hãy tải lại tiến độ.");

function progress(job: SyncJob) {
  const parsed = checkpointSchema.safeParse(job.checkpoint);
  const cp = parsed.success ? parsed.data : null;
  return { id: job.id, playerId: job.playerId, status: job.status, requestedCount: job.requestedCount, queueId: cp?.queueId ?? soloQueue,
    total: cp?.ids?.length ?? null, processed: cp?.index ?? 0, stored: cp?.stored ?? 0, skipped: cp?.skipped ?? 0,
    missingDetails: cp?.missingDetails ?? 0, missingTimelines: cp?.missingTimelines ?? 0, attempts: job.attempts,
    retryAt: job.retryAt?.toISOString() ?? null, leaseUntil: job.leaseUntil?.toISOString() ?? null,
    errorCode: job.errorCode, updatedAt: job.updatedAt.toISOString(), catalogVersion: cp?.catalogVersion ?? null };
}
export type JobView = ReturnType<typeof progress>;

export class SyncService {
  private readonly source: SyncSource;
  constructor(private db: PrismaClient, source?: SyncSource) {
    this.source = source ?? new RiotClient(databaseRateGate(db));
  }

  async create(ownerId: string, playerId: string, count: number, queueId: Checkpoint["queueId"] = soloQueue) {
    if (!Number.isInteger(count) || count < 1 || count > matchWindow) throw new ApiError(422, "INVALID_COUNT", "Số trận chưa hợp lệ.");
    return this.db.$transaction(async (tx) => {
      const [player] = await tx.$queryRaw<Checkpoint["identity"][]>`
        SELECT game_name AS "gameName", tag_line AS "tagLine", platform FROM players
        WHERE id=${playerId}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE
      `;
      if (!player) throw new ApiError(404, "PLAYER_NOT_FOUND", "Không tìm thấy cầu thủ.");
      try { routing(player.platform); } catch { throw new ApiError(422, "UNSUPPORTED_PLATFORM", "Máy chủ này chưa được hỗ trợ."); }
      let active = await tx.syncJob.findFirst({ where: { ownerId, playerId, status: { in: [...liveStatuses] } }, orderBy: { createdAt: "desc" } });
      if(active && active.requestedCount>matchWindow){
        await tx.syncJob.update({where:{id:active.id},data:{status:"FAILED",errorCode:"WINDOW_CHANGED",leaseToken:null,leaseUntil:null,retryAt:null}});
        active=null;
      }
      if (active && progress(active).queueId !== queueId) throw new ApiError(409, "ACTIVE_JOB", "Cần hoàn tất lần đồng bộ hàng chờ hiện tại.");
      return progress(active ?? await tx.syncJob.create({ data: { ownerId, playerId, requestedCount: count, checkpoint: initialCheckpoint(player, queueId) } }));
    });
  }

  async read(ownerId: string, id: string) {
    const job = await this.db.syncJob.findFirst({ where: { id, ownerId } });
    if (!job) throw jobMissing();
    return progress(job);
  }

  async latest(ownerId: string, playerId: string, queueId: Checkpoint["queueId"]) {
    // Older checkpoints omitted queueId and belong to Solo/Duo.
    const [latest] = await this.db.$queryRaw<{ id: string }[]>`
      SELECT id FROM sync_jobs
      WHERE owner_id=${ownerId}::uuid AND player_id=${playerId}::uuid
        AND COALESCE(checkpoint->>'queueId', '420')=${String(queueId)}
      ORDER BY created_at DESC, id DESC LIMIT 1
    `;
    if (!latest) return null;
    const job = await this.db.syncJob.findFirst({ where: { id: latest.id, ownerId, playerId } });
    return job ? progress(job) : null;
  }

  private claim(ownerId: string, id: string, token: string, retry: boolean) {
    const now = new Date();
    return this.db.$transaction(async (tx) => {
      const row = await tx.syncJob.findFirst({ where: { id, ownerId } });
      if (!row) throw jobMissing();
      // New jobs and manual retries serialize on the same player to prevent two active jobs.
      await tx.$queryRaw`SELECT id FROM players WHERE id=${row.playerId}::uuid AND owner_id=${ownerId}::uuid FOR UPDATE`;
      if(row.requestedCount>matchWindow){
        if(["COMPLETED","PARTIAL"].includes(row.status))throw new ApiError(409,"JOB_NOT_READY","Lần đồng bộ đã kết thúc.");
        return tx.syncJob.update({where:{id,ownerId},data:{status:"FAILED",errorCode:"WINDOW_CHANGED",leaseToken:null,leaseUntil:null,retryAt:null}});
      }
      const allowed: Prisma.SyncJobWhereInput[] = [
        { status: "PENDING" }, { status: "RUNNING", OR: [{ leaseUntil: { lte: now } }, { leaseUntil: null }] },
        { status: "PAUSED", OR: [{ retryAt: { lte: now } }, { retryAt: null }] },
      ];
      const recovery: Prisma.SyncJobUpdateManyMutationInput = {};
      if (retry && row.status === "FAILED") {
        const newer = await tx.syncJob.findFirst({ where: { ownerId, playerId: row.playerId, id: { not: id }, status: { in: [...liveStatuses] } } });
        if (newer) throw new ApiError(409, "ACTIVE_JOB", "Cầu thủ đang có lần đồng bộ khác.");
        allowed.push({ status: "FAILED" });
        recovery.attempts = 0;
        if (row.errorCode === "UNKNOWN_CHAMPION") {
          const cp = checkpointSchema.parse(row.checkpoint);
          recovery.checkpoint = { ...cp, catalogVersion: null };
        }
      }
      const [claimed] = await tx.syncJob.updateManyAndReturn({ where: { id, ownerId, OR: allowed },
        data: { status: "RUNNING", leaseToken: token, leaseUntil: new Date(now.getTime() + leaseMs), retryAt: null, errorCode: null,
          ...recovery } });
      if (!claimed) throw new ApiError(409, "JOB_NOT_READY", "Lần đồng bộ đã kết thúc, đang chạy hoặc chưa đến hạn thử lại.");
      return claimed;
    });
  }

  async run(ownerId: string, id: string, retry = false) {
    const token = randomUUID();
    const job = await this.claim(ownerId, id, token, retry);
    if(job.status!=="RUNNING")return progress(job);
    const lease = () => ({ id, ownerId, leaseToken: token, status: "RUNNING" as const, leaseUntil: { gt: new Date() } });
    try {
      const player = await this.db.player.findFirstOrThrow({ where: { id: job.playerId, ownerId }, select: identityFields });
      const parsed = checkpointSchema.safeParse(job.checkpoint ?? initialCheckpoint(player));
      if (!parsed.success) throw new SyncFault("INVALID_CHECKPOINT");
      const cp = parsed.data;
      if(cp.ids && cp.ids.length>job.requestedCount)throw new SyncFault("INVALID_CHECKPOINT");
      const target = cp.identity;
      const checkPlayer = async (tx: Prisma.TransactionClient, binding: boolean) => {
        const row = await tx.player.findFirst({ where: { id: job.playerId, ownerId, ...target }, select: { puuid: true } });
        if (!row || (cp.puuid && row.puuid !== cp.puuid && !(binding && row.puuid === null))) throw new SyncFault("IDENTITY_CHANGED");
      };
      // Fence every write and renew the lease in the transaction that advances the cursor.
      const save = (write?: (tx: Prisma.TransactionClient) => Promise<void>, binding = false) => this.db.$transaction(async (tx) => {
        // Other members' concurrent match imports need FK key-share locks on this player.
        await tx.$queryRaw`SELECT id FROM players WHERE id=${job.playerId}::uuid AND owner_id=${ownerId}::uuid FOR NO KEY UPDATE`;
        const locked = await tx.syncJob.updateMany({ where: lease(), data: { leaseUntil: new Date(Date.now() + leaseMs) } });
        if (!locked.count) throw lostLease();
        await checkPlayer(tx, binding);
        if (write) await write(tx);
        await tx.syncJob.update({ where: { id, ownerId }, data: { checkpoint: checkpointSchema.parse(cp),
          cursor: cp.ids?.[cp.index - 1] ?? null, attempts: 0 } });
      });
      if (!cp.puuid) {
        cp.puuid = (await this.source.account(target.platform, target.gameName, target.tagLine)).puuid;
        await save(async (tx) => { await tx.player.update({ where: { id: job.playerId, ownerId }, data: { puuid: cp.puuid } }); }, true);
      }
      const puuid = cp.puuid;
      if (!cp.rankDone) {
        const ranks = await this.source.rank(target.platform, puuid);
        const fetchedAt = new Date().toISOString();
        const rankFor = (queueType: string) => storedRank.parse({ platform: target.platform, fetchedAt,
          entry: ranks.find((r) => r.queueType === queueType) ?? null });
        cp.rankDone = true;
        await save(async (tx) => { await tx.player.update({ where: { id: job.playerId, ownerId }, data: { soloRank: rankFor("RANKED_SOLO_5x5"), flexRank: rankFor("RANKED_FLEX_SR") } }); });
      }
      if (!cp.catalogVersion) {
        cp.catalogVersion = (await saveCatalog(this.db, this.source)).catalogVersion;
        await save();
      }
      if (!cp.ids) {
        cp.ids = [...new Set(await this.source.ids(target.platform, puuid, job.requestedCount, cp.queueId))].slice(0, job.requestedCount);
        await save();
      }
      const end = Math.min(cp.index + batchSize, cp.ids.length);
      while (cp.index < end) {
        const matchId = cp.ids[cp.index];
        let raw;
        try { raw = await this.source.match(target.platform, matchId); }
        catch (error) {
          if (!(error instanceof SyncFault && error.code === "RIOT_404")) throw error;
          cp.missingDetails++; cp.index++;
          await save();
          continue;
        }
        const match = normalizeMatch(raw, matchId, puuid, cp.queueId);
        if (!match) { cp.skipped++; cp.index++; await save(); continue; }
        let timeline = null;
        try { timeline = normalizeTimeline(await this.source.timeline(target.platform, matchId), match); }
        catch (error) { if (!(error instanceof SyncFault && error.code === "RIOT_404")) throw error; }
        const payload = timeline;
        await save(async (tx) => {
          const available = await persistMatch(tx, ownerId, match, payload);
          if (!available) cp.missingTimelines++;
          cp.stored++; cp.index++;
        });
      }
      const status = cp.index < cp.ids.length ? "PENDING" : cp.missingTimelines || cp.missingDetails ? "PARTIAL" : "COMPLETED";
      const [released] = await this.db.syncJob.updateManyAndReturn({ where: lease(),
        data: { status, leaseToken: null, leaseUntil: null, attempts: 0, errorCode: null } });
      if (!released) throw lostLease();
      return progress(released);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      const fault = error instanceof SyncFault ? error :
        new SyncFault(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" ? "IDENTITY_CONFLICT" : "SYNC_INTERNAL");
      const current = await this.db.syncJob.findFirst({ where: lease() });
      if (!current) throw lostLease();
      const pacing = fault.code === "RATE_WAIT" || fault.code === "RIOT_429";
      const attempts = current.attempts + (pacing ? 0 : 1);
      const transient = pacing || fault.code === "NETWORK_TIMEOUT" || /^(RIOT|CATALOG)_5[0-9]{2}$/.test(fault.code);
      const paused = transient && (pacing || attempts < 4);
      const delay = Math.max(10000, fault.retryMs ?? 0, pacing ? 0 : 1000 * 2 ** Math.min(attempts, 4) + Math.random() * 500);
      const [released] = await this.db.syncJob.updateManyAndReturn({ where: lease(), data: {
        status: paused ? "PAUSED" : "FAILED", errorCode: fault.code, leaseUntil: null, leaseToken: null, attempts,
        retryAt: paused ? new Date(Date.now() + delay) : null } });
      if (!released) throw lostLease();
      return progress(released);
    }
  }
}
