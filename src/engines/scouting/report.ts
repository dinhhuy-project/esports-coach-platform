import {matchWindow,boundedMatchWindow} from "@/config/match-window";
import { z } from "zod";
import { phases, roles } from "@/config/player-analytics";
import { calculateProfiles } from "@/engines/player/profile";
import { laneDifferentials } from "@/engines/player/timeline";
import { ratio, recencyWeight, round, sampleConfidence, sum } from "@/engines/player/math";
import { profileSchema, type Game, type Filters } from "@/engines/player/types";
import { storedAnalyzeInput } from "@/modules/analytics/contracts";

import { rules, scoutingVersion } from "@/config/scouting";
const number = z.number().finite().nullable();
const count = z.number().int().nonnegative();
const rate = z.object({ count, total: count, rate: number });
const confidence = profileSchema.shape.confidence;
const sample = z.object({
  id: z.string(),
  champion: z.number(),
  patch: z.string(),
  at: z.iso.datetime(),
  earlyDeath: z.boolean().nullable(),
  gd15: number,
  goldShare: number,
  damageShare: number,
  phases: z.record(z.enum(phases), number),
});
const roleReport = z.object({
  role: z.enum(roles),
  sample: count,
  coverage: z.number(),
  confidence,
  phases: profileSchema.shape.phases,
  strongPhases: z.array(z.enum(phases)),
  threats: z.array(profileSchema.shape.pool.element.extend({ threat: number, confidence })),
  deaths: rate,
  deficit: rate,
  medianGd15: number,
  laneWeakness: z.boolean().nullable(),
  resourceGames: count,
  goldShare: number,
  damageShare: number,
  hypothesis: z.enum(["CARRY", "WEAK_SIDE"]).nullable(),
  evidence: z.array(sample),
});
const teamGame = z.object({
  id: z.string(),
  patch: z.string(),
  at: z.iso.datetime(),
  side: z.enum(["BLUE", "RED"]),
  goldLeader: z.uuid().nullable(),
  damageLeader: z.uuid().nullable(),
  members: z.array(z.uuid()).length(5),
  win: z.boolean().nullable(),
});
export const reportSchema = z.object({
  version: z.enum(["scouting-1.0.0", scoutingVersion]),
  profileVersion: z.string(),
  rules: z.object({
    cutoffMinutes: count,
    minimum: count,
    carry: z.number(),
    weak: z.number(),
    deficitFrequency: z.number(),
    phaseStrong: z.number(),
    threat: z.object({ pick: z.number(), win: z.number(), performance: z.number() }),
    oneTrick: z.object({ games: count, pickRate: z.number(), peerGames: count, gap: z.number() }),
  }),
  asOf: z.iso.datetime(),
  filters: storedAnalyzeInput,
  opponentId: z.uuid(),
  name: z.string(),
  individualQueue: z.literal(420),
  teamQueue: z.literal(440),
  players: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      riotId: z.string().nullable(),
      declaredRole: z.enum(roles).nullable(),
      roles: z.array(roleReport),
    }),
  ),
  team: z.object({
    games: z.array(teamGame),
    results: rate,
    confidence,
    resourceLeaders: z.array(z.object({ playerId: z.uuid(), games: count })),
    resourceSamples: count,
  }),
});
export type Report = z.infer<typeof reportSchema>;
export type TeamGame = z.infer<typeof teamGame>;
function fraction(matches: boolean[]) {
  const count = matches.filter(Boolean).length;
  return { count, total: matches.length, rate: ratio(count, matches.length) };
}
export function teamResults(games: TeamGame[], asOf: string) {
  games=[...games].sort((a,b)=>b.at.localeCompare(a.at)||a.id.localeCompare(b.id)).slice(0,matchWindow);
  const results = fraction(games.flatMap((g) => (g.win === null ? [] : [g.win])));
  const cutoff = Date.parse(asOf);
  const recency = games.reduce((total, g) => total + (g.win === null ? 0 : recencyWeight(g.at, cutoff)), 0);
  const resourceLeaders = new Map<string, number>();
  const measured = games.filter((g) => g.goldLeader !== null && g.damageLeader !== null);
  for (const g of measured) {
    if (g.goldLeader && g.goldLeader === g.damageLeader)
      resourceLeaders.set(g.goldLeader, (resourceLeaders.get(g.goldLeader) ?? 0) + 1);
  }
  return {
    games,
    results,
    confidence: sampleConfidence(results.total, ratio(results.total, games.length) ?? 0, ratio(recency, results.total) ?? 0),
    resourceSamples: measured.length,
    resourceLeaders: [...resourceLeaders]
      .map(([playerId, games]) => ({ playerId, games }))
      .sort((a, b) => b.games - a.games || a.playerId.localeCompare(b.playerId)),
  };
}
function earlyDeath(g: Game): boolean | null {
  const end = rules.cutoffMinutes * 60000;
  if (g.duration * 1000 < end || !g.frames.length || g.frames[0].timestamp > 5000) return null;
  let previous = -1,
    covered = false;
  for (const frame of g.frames) {
    if (frame.timestamp <= previous || (previous >= 0 && frame.timestamp - previous > 75000)) return null;
    previous = frame.timestamp;
    if (previous >= end) {
      covered = true;
      break;
    }
  }
  if (!covered) return null;
  const kills = g.frames.flatMap((f) =>
    f.events.filter((e) => e.type === "CHAMPION_KILL" && e.timestamp < end),
  );
  if (kills.some((e) => e.victimId === g.ownSlot)) return true;
  return kills.some((e) => !e.victimId || e.victimId > 10) ? null : false;
}
function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}
export function scoutPlayer(games: Game[], filters: Filters, asOf: string) {
  filters={...filters,limit:boundedMatchWindow(filters.limit)};
  const byId = new Map(
    games
      .filter(
        (g) =>
          g.source === filters.source && g.queueId === 420 && (!filters.patch || g.patch === filters.patch),
      )
      .map((g) => [g.id, g]),
  );
  return calculateProfiles(games, { ...filters, queueId: 420 }, asOf)
    .filter((p) => p.sample > 0)
    .map((p) => {
      const evidence = p.history.map((h) => {
        const g = byId.get(h.id)!;
        const self = g.slots.find((s) => s.slot === g.ownSlot)!;
        const team = g.slots.filter((s) => s.side === self.side);
        const share = (key: "goldEarned" | "totalDamageDealtToChampions") =>
          team.length === 5
            ? ratio(self.stats?.[key] ?? null, sum(team.map((s) => s.stats?.[key] ?? null)))
            : null;
        return {
          id: g.id,
          champion: g.championId,
          patch: g.patch,
          at: g.playedAt,
          earlyDeath: earlyDeath(g),
          gd15: laneDifferentials(g, self, p.role).gd15,
          goldShare: share("goldEarned"),
          damageShare: share("totalDamageDealtToChampions"),
          phases: h.phases,
        };
      });
      const lane = evidence.flatMap((e) => (e.gd15 === null ? [] : [e.gd15]));
      const deficit = fraction(lane.map((n) => n < 0));
      const medianGd15 = median(lane);
      const paired = evidence.filter((e) => e.goldShare !== null && e.damageShare !== null);
      const mean = (key: "goldShare" | "damageShare") => {
        if (!paired.length) return null;
        const first = paired[0][key]!;
        return first + paired.reduce((n, e) => n + (e[key]! - first), 0) / paired.length;
      };
      const goldShare = mean("goldShare"),
        damageShare = mean("damageShare");
      let hypothesis: "CARRY" | "WEAK_SIDE" | null = null;
      if (paired.length >= rules.minimum && goldShare !== null && damageShare !== null) {
        if (goldShare >= rules.carry && damageShare >= rules.carry) hypothesis = "CARRY";
        if (goldShare <= rules.weak && damageShare <= rules.weak) hypothesis = "WEAK_SIDE";
      }
      const threats = p.pool
        .map((c) => ({
          ...c,
          threat:
            c.performance === null || c.adjustedWinRate === null
              ? null
              : round(
                  rules.threat.pick * c.pickRate * 100 +
                    rules.threat.win * c.adjustedWinRate * 100 +
                    rules.threat.performance * c.performance,
                ),
          confidence: lowerConfidence(p.confidence, Math.min(c.scoredGames, c.knownResults)),
        }))
        .sort((a, b) => (b.threat ?? -1) - (a.threat ?? -1) || a.id - b.id);
      return {
        role: p.role,
        sample: p.sample,
        coverage: p.coverage,
        confidence: p.confidence,
        phases: p.phases,
        strongPhases: phases.filter(
          (key) => p.phases[key].games >= rules.minimum && (p.phases[key].score ?? -1) >= rules.phaseStrong,
        ),
        threats,
        deaths: fraction(evidence.flatMap((e) => (e.earlyDeath === null ? [] : [e.earlyDeath]))),
        deficit,
        medianGd15,
        laneWeakness:
          lane.length >= rules.minimum && medianGd15 !== null
            ? medianGd15 < 0 && deficit.rate! >= rules.deficitFrequency
            : null,
        resourceGames: paired.length,
        goldShare,
        damageShare,
        hypothesis,
        evidence,
      };
    });
}
function lowerConfidence(level: z.infer<typeof confidence>, n: number) {
  const levels = confidence.options;
  const observed = sampleConfidence(n);
  return levels.indexOf(level) < levels.indexOf(observed) ? level : observed;
}
