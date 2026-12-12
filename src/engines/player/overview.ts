import championClasses from "@/config/champion-classes.json";
import type { MatchEvidence, Profile } from "./types";

function summarize(games: MatchEvidence[]) {
  const results = games.filter((g) => g.win !== null);
  const withKda = games.filter((g) => g.kills != null && g.deaths != null && g.assists != null);
  const total = (stat: "kills" | "deaths" | "assists") => withKda.reduce((sum, g) => sum + (g[stat] ?? 0), 0);
  const wins = results.filter((g) => g.win).length;
  function meanMetric(key: string) {
    const values = games.flatMap((g) => {
      const raw = key === "cspm" && g.csPerMinute !== undefined ? g.csPerMinute : g.metrics.find((m) => m.metric === key)?.raw;
      return raw == null ? [] : [raw];
    });
    return { mean: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null, count: values.length };
  }
  function countKills(key: "doubleKills" | "tripleKills" | "quadraKills" | "pentaKills") {
    const values = games.flatMap((g) => g[key] == null ? [] : [g[key]]);
    return { total: values.length ? values.reduce((sum, v) => sum + v, 0) : null, count: values.length };
  }
  const duration = games.reduce((sum, g) => sum + g.duration, 0);
  return {
    duration, averageDuration: games.length ? duration / games.length : null,
    goldPerMinute: meanMetric("gpm"), visionPerMinute: meanMetric("vpm"), damageShare: meanMetric("share"),
    goldDiff15: meanMetric("gd15"),
    doubleKills: countKills("doubleKills"), tripleKills: countKills("tripleKills"),
    quadraKills: countKills("quadraKills"), pentaKills: countKills("pentaKills"),
    avgKills: withKda.length ? total("kills") / withKda.length : null,
    avgDeaths: withKda.length ? total("deaths") / withKda.length : null,
    avgAssists: withKda.length ? total("assists") / withKda.length : null,
    csPerMinute: meanMetric("cspm"), damagePerMinute: meanMetric("dpm"), killParticipation: meanMetric("kp"),
    games: games.length, wins, losses: results.length - wins,
    winRate: results.length ? wins / results.length : null,
    kda: withKda.length ? (total("kills") + total("assists")) / Math.max(1, total("deaths")) : null,
    kdaGames: withKda.length,
  };
}

export function rankedOverview(profiles: Profile[]) {
  const games = profiles.flatMap((p) => p.history).sort((a, b) =>
    b.playedAt.localeCompare(a.playedAt) || a.id.localeCompare(b.id));
  const groups = new Map<number, MatchEvidence[]>();
  for (const game of games) {
    const group = groups.get(game.championId) ?? [];
    group.push(game);
    groups.set(game.championId, group);
  }
  const activity = Array.from({ length: 6 }, (_, i) => ({ startHour: i * 4, games: 0 }));
  const weekdays = Array.from({ length: 7 }, (_, day) => ({ day, games: 0, wins: 0, results: 0 }));
  const classes = new Map<string, number>();
  const names: Readonly<Record<string, string>> = championClasses;
  for (const game of games) {
    const day = weekdays[(new Date(Date.parse(game.playedAt) + 7 * 3600000).getUTCDay() + 6) % 7];
    day.games++;
    if (game.win !== null) day.results++;
    if (game.win) day.wins++;
    const tag = names[game.championId];
    if (tag) classes.set(tag, (classes.get(tag) ?? 0) + 1);
    const localHour = (new Date(game.playedAt).getUTCHours() + 7) % 24;
    activity[Math.floor(localHour / 4)].games++;
  }
  return {
    asOf: profiles[0]?.asOf ?? null,
    activity, weekdays,
    classes: Array.from(classes, ([name, count]) => ({ name, count })).sort((a,b) => b.count - a.count || a.name.localeCompare(b.name)),
    latest: summarize(games.slice(0, 20)),
    sides: (["BLUE","RED"] as const).map((side) => {
      const rows = games.filter((g) => g.side === side);
      const results = rows.filter((g) => g.win !== null);
      return { side, games: rows.length, results: results.length, wins: results.filter((g) => g.win).length };
    }),
    ...summarize(games),
    roles: profiles.map((p) => ({ role: p.role, games: p.sample })),
    champions: Array.from(groups, ([id, rows]) => ({ id, name: rows[0].championName, ...summarize(rows) }))
      .sort((a, b) => b.games - a.games || a.id - b.id),
    recent: games.slice(0, 10).map(({ id, championId, championName, playedAt, win }) => ({ id, championId, championName, playedAt, win })),
  };
}
