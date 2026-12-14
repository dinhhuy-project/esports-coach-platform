import {matchWindow} from "@/config/match-window";
import { seedTournamentDemo } from "./tournament-demo";
import type { PrismaClient } from "../src/generated/prisma/client";
import { seedDemo } from "./demo";
import { seedLineupDemo } from "./lineup-demo";
import { seedScoutingDemo } from "./scouting-demo";
import { AnalyticsService } from "../src/modules/analytics/service";
import { LineupService } from "../src/modules/lineups/service";
import { generate, ranked, comparison } from "../src/engines/lineup/generate";
import { roles } from "../src/config/player-analytics";

// Labeled fixtures; never an HTTP route or silent Riot fallback.
export async function seedReleaseDemo(db: PrismaClient, email?: string, password?: string) {
  const { coachId, teamId } = await seedDemo(db, email, password);
  const home = await seedLineupDemo(db, coachId, teamId);
  const enemy = await seedScoutingDemo(db, coachId);
  const reserve = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM teams WHERE id=${enemy.opponentId}::uuid FOR UPDATE`;
    const player = await tx.player.upsert({where:{ownerId_puuid:{ownerId:coachId,puuid:"DEMO-M06-RESERVE"}},update:{},create:{ownerId:coachId,puuid:"DEMO-M06-RESERVE",displayName:"Dự bị đối thủ · DEMO",gameName:"DEMO RESERVE",tagLine:"DEMO",platform:"VN2"}});
    if(!await tx.teamRoster.findFirst({where:{teamId:enemy.opponentId,playerId:player.id,activeTo:null}}))
      await tx.teamRoster.create({data:{ownerId:coachId,teamId:enemy.opponentId,teamKind:"OPPONENT",playerId:player.id,primaryRole:null,eligibleRoles:[]}});
    return player.id;
  });
  enemy.ids=[...enemy.ids,reserve];
  const tournaments={
    standard:await seedTournamentDemo(db,coachId,teamId,enemy.opponentId,home,enemy.ids,"STANDARD"),
    fearless:await seedTournamentDemo(db,coachId,teamId,enemy.opponentId,home,enemy.ids,"FEARLESS"),
  };

  const analytics = new AnalyticsService(db);
  for (const id of [...home, ...enemy.ids])
    for (const queueId of [420, 440] as const)
      await analytics.refresh(coachId, id, { source: "DEMO", queueId, patch: null, limit: matchWindow });
  const ctx = await new LineupService(db).matrix(coachId, teamId, { source: "DEMO", patch: null }, home);
  const options = generate(ctx).options;
  const baseline = options.find((o) => roles.every((r) => ctx.members.find((m) => m.id === o.starters[r])?.primaryRole === r));
  const best = ranked(options, "DEFAULT")[0];
  if (!best || !baseline) throw new Error("Incomplete release DEMO baseline.");
  const names = (option: typeof best) => Object.fromEntries(roles.map((r) => [r, ctx.members.find((m) => m.id === option.starters[r])!.name]));
  return { source: "DEMO", tournaments, homePlayers: home.length, opponentPlayers: enemy.ids.length,
    feasible: options.length, baseline: { roles: names(baseline), rating: baseline.ratings.DEFAULT },
    best: { roles: names(best), rating: best.ratings.DEFAULT },
    delta: comparison(best, baseline), interpretation: "Fixture heuristic comparison only; not a win probability or measured coaching improvement." };
}
