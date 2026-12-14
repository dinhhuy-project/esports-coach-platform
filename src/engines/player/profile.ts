import {boundedMatchWindow} from "@/config/match-window";
import {
  algorithmVersion,
  aggressionWeights,
  poolRules,
  bounds,
  componentMetrics,
  components,
  halfLifeDays,
  minimumCoverage,
  phases,
  radarAxes,
  roles,
  settings,
  type Metric,
  type Role,
} from "@/config/player-analytics";
import { average, byKey, composite, consistency, effectiveSample, normalize, ratio, recencyWeight, round, sampleConfidence, sum } from "./math";
import { timelineMetrics } from "./timeline";
import type { Filters, Game, MatchEvidence, Profile, Slot, Value } from "./types";

const rounded = (value: Value) => (value === null ? null : round(value));
function evaluate(game: Game, self: Slot, role: Role, asOf: number): MatchEvidence {
  const stats = self.stats,
    minutes = game.duration / 60;
  const team = game.slots.filter((p) => p.side === self.side);
  const teamSum = (stat: "kills" | "totalDamageDealtToChampions") =>
    team.length === 5 ? sum(team.map((p) => p.stats?.[stat] ?? null)) : null;
  const takedowns = sum([stats?.kills ?? null, stats?.assists ?? null]);
  const timeline = timelineMetrics(game, self, role);
  const raw: Record<Metric, Value> = {
    kp: ratio(takedowns, teamSum("kills")),
    kda: ratio(takedowns, stats?.deaths == null ? null : Math.max(1, stats.deaths)),
    gpm: ratio(stats?.goldEarned ?? null, minutes),
    cspm: ratio(sum([stats?.totalMinionsKilled ?? null, stats?.neutralMinionsKilled ?? null]), minutes),
    dpm: ratio(stats?.totalDamageDealtToChampions ?? null, minutes),
    share: ratio(stats?.totalDamageDealtToChampions ?? null, teamSum("totalDamageDealtToChampions")),
    gd15: timeline.gd15,
    xp15: timeline.xp15,
    cs15: timeline.cs15,
    earlyKp: timeline.earlyKp,
    earlyObjectives: timeline.earlyObjectives,
    vpm: ratio(stats?.visionScore ?? null, minutes),
    wardsPm: ratio(stats?.wardsPlaced ?? null, minutes),
    objectives: timeline.objectives,
    deathsPm: ratio(stats?.deaths ?? null, minutes),
  };
  const config = settings[role],
    parts = componentMetrics(role);
  let coverage = 0;
  const metrics: MatchEvidence["metrics"] = [];
  const scores = byKey(components, (key) => {
    const group = composite(
      parts[key].map(([metric, weight]) => {
        const range = bounds(role, metric);
        const value = normalize(raw[metric], range, metric === "deathsPm");
        metrics.push({
          metric,
          raw: rounded(raw[metric]),
          score: rounded(value),
          lower: range[0],
          upper: range[1],
          weight: (config.weights[key] * weight) / 100,
        });
        return { value, weight };
      }),
    );
    coverage += (config.weights[key] * group.coverage) / 100;
    return rounded(group.score);
  });
  const score =
    scores[config.core] !== null && coverage + 1e-10 >= minimumCoverage
      ? composite(components.map((key) => ({ value: scores[key], weight: config.weights[key] }))).score
      : null;
  return {
    id: game.id,
    playedAt: game.playedAt,
    duration: game.duration,
    patch: game.patch,
    championId: game.championId,
    championName: game.championName,
    side: self.side,
    doubleKills: stats?.doubleKills ?? null,
    tripleKills: stats?.tripleKills ?? null,
    quadraKills: stats?.quadraKills ?? null,
    pentaKills: stats?.pentaKills ?? null,
    csPerMinute: rounded(raw.cspm),
    kills: stats?.kills ?? null,
    deaths: stats?.deaths ?? null,
    assists: stats?.assists ?? null,
    win: game.winningSide === null ? null : game.winningSide === self.side,
    coverage: round(coverage),
    score: rounded(score),
    weight: recencyWeight(game.playedAt, asOf),
    timeline: game.frames.length > 0,
    objectiveEvidence: timeline.objectiveEvidence,
    metrics,
    components: scores,
    phases: byKey(phases, (p) => rounded(timeline.phases[p])),
  };
}
function evidence(games: MatchEvidence[], read: (g: MatchEvidence) => Value) {
  const parts = games.map((g) => ({ value: read(g), weight: g.weight }));
  return { score: rounded(average(parts)), games: parts.filter((p) => p.value !== null).length };
}
function pool(games: MatchEvidence[]): Profile["pool"] {
  const groups = new Map<number, MatchEvidence[]>();
  for (const game of games) {
    const group = groups.get(game.championId) ?? [];
    group.push(game);
    groups.set(game.championId, group);
  }
  return [...groups.entries()]
    .map(([id, rows]) => {
      const perf = evidence(rows, (g) => g.score),
        gamesPlayed = rows.length;
      const known = rows.filter((g) => g.win !== null).length,
        wins = rows.filter((g) => g.win).length;
      const others = evidence(
        games.filter((g) => g.championId !== id),
        (g) => g.score,
      );
      const relativeGap = perf.score !== null && others.score !== null ? round(perf.score - others.score) : null;
      const pickRate = gamesPlayed / games.length;
      const category =
        perf.score === null
          ? null
          : perf.games >= poolRules.signature.games && perf.score >= poolRules.signature.score
            ? ("Signature" as const)
            : perf.games >= poolRules.comfort.games && perf.score >= poolRules.comfort.score
              ? ("Comfort" as const)
              : ("Experimental" as const);
      return {
        id,
        name: rows[0].championName,
        games: gamesPlayed,
        wins,
        knownResults: known,
        winRate: rounded(ratio(wins, known)),
        adjustedWinRate: known ? round((wins + 5) / (known + 10)) : null,
        performance: perf.score,
        scoredGames: perf.games,
        effectiveSample: effectiveSample(rows.map((g) => g.weight)),
        pickRate: round(pickRate),
        lastPlayed: rows[0].playedAt,
        category,
        relativeGap,
        peerGames: others.games,
        oneTrick: perf.games >= poolRules.oneTrick.games && pickRate >= poolRules.oneTrick.pickRate &&
          others.games >= poolRules.oneTrick.peerGames && relativeGap !== null && relativeGap >= poolRules.oneTrick.gap,
      };
    })
    .sort((a, b) => b.games - a.games || a.id - b.id);
}
export function calculateProfiles(input: Game[], filters: Filters, asOf: string): Profile[] {
  const cutoff = Date.parse(asOf);
  if (!Number.isFinite(cutoff) || !Number.isInteger(filters.limit) || filters.limit < 1)
    throw new RangeError("Invalid analysis window");
  filters={...filters,limit:boundedMatchWindow(filters.limit)};
  const candidates = input
    .flatMap((game) => {
      const self = game.slots.find((p) => p.slot === game.ownSlot);
      if (
        !self?.role ||
        game.source !== filters.source ||
        game.queueId !== (filters.queueId ?? 420) ||
        (filters.patch && game.patch !== filters.patch) ||
        game.duration < 300 ||
        !(Date.parse(game.playedAt) + game.duration * 1000 <= cutoff)
      )
        return [];
      return [{ game, self, role: self.role }];
    })
    .sort(
      (a, b) =>
        Date.parse(b.game.playedAt) - Date.parse(a.game.playedAt) ||
        (a.game.id < b.game.id ? -1 : a.game.id > b.game.id ? 1 : 0),
    )
    .slice(0, filters.limit);
  return roles.map((role) => {
    const history = candidates
      .filter((p) => p.role === role)
      .map(({ game, self }) => evaluate(game, self, role, cutoff));
    const valid = history.filter((g) => g.score !== null);
    const coverage = rounded(average(history.map((g) => ({ value: g.coverage, weight: g.weight })))) ?? 0;
    const recent = valid.length ? valid.reduce((s, g) => s + g.weight, 0) / valid.length : 0;
    return {
      ...filters,
      queueId: filters.queueId ?? 420,
      role,
      version: algorithmVersion,
      asOf,
      patches: [...new Set(history.map((g) => g.patch))],
      halfLifeDays,
      sample: history.length,
      valid: valid.length,
      windowStart: history.at(-1)?.playedAt ?? null,
      windowEnd: history[0]?.playedAt ?? null,
      effectiveSample: effectiveSample(valid.map((g) => g.weight)),
      coverage,
      confidence: sampleConfidence(valid.length, coverage, recent),
      performance: evidence(valid, (g) => g.score).score,
      consistency: consistency(valid.map((g) => g.score!)),
      components: byKey(components, (key) => evidence(history, (g) => g.components[key])),
      phases: byKey(phases, (key) => evidence(history, (g) => g.phases[key])),
      radar: byKey(radarAxes, (key) =>
        evidence(history, (g) =>
          key === "aggression"
            ? composite([
                { value: g.components.combat, weight: aggressionWeights.combat },
                { value: g.components.damage, weight: aggressionWeights.damage },
              ]).score
            : g.components[key],
        ),
      ),
      pool: pool(history),
      history,
    };
  });
}
