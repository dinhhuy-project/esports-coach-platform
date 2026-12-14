import {matchWindow} from "@/config/match-window";
import type { Role } from "@/config/player-analytics";
import { minimumRoleGames, pairRules, pairShrinkage } from "@/config/lineup";
import { average, round } from "@/engines/player/math";
import type { Member, Pair } from "./types";

export type SharedGame = {
  id: string;
  at?:string;
  winner: "BLUE" | "RED" | null;
  slots: { slot: number; id: string | null; role: Role | null; side: "BLUE" | "RED" }[];
  credits: { kind: "kills" | "objectives"; killer: number; assists: number[] }[];
};
export function pairKey(a: string, roleA: Role, b: string, roleB: Role): string {
  return a < b ? [a, roleA, b, roleB].join("/") : [b, roleB, a, roleA].join("/");
}
export function pairScore(
  first: Member,
  firstRole: Role,
  second: Member,
  secondRole: Role,
  games: SharedGame[],
): Pair {
  const [a, ar, b, br] =
    first.id < second.id
      ? ([first, firstRole, second, secondRole] as const)
      : ([second, secondRole, first, firstRole] as const);
  const rule = pairRules.find((r) => (r.a === ar && r.b === br) || (r.a === br && r.b === ar));
  let predicted: number | null = null;
  const styleInputs: Pair["styleInputs"] = [];
  if (rule) {
    for (const [m, r, axis] of [
      [a, ar, rule.a === ar ? rule.left : rule.right],
      [b, br, rule.b === br ? rule.right : rule.left],
    ] as const) {
      const profile = m.profiles[r],
        signal = profile?.signals[axis];
      styleInputs.push({
        playerId: m.id,
        axis,
        score: signal?.score ?? null,
        games: signal?.games ?? 0,
        asOf: profile?.asOf ?? null,
      });
    }
    const [x, y] = styleInputs;
    if (x?.score != null && y?.score != null && x.games >= minimumRoleGames && y.games >= minimumRoleGames)
      predicted = round((x.score + y.score) / 2);
  }
  const joint = { kills: { joint: 0, total: 0 }, objectives: { joint: 0, total: 0 } };
  const ids = new Set<string>();
  let wins = 0,
    results = 0;
  const ordered=[...games].sort((a,b)=>(b.at??"").localeCompare(a.at??"")||a.id.localeCompare(b.id));
  for (const g of ordered) {
    if(ids.size===matchWindow)break;
    if (ids.has(g.id)) continue;
    const x = g.slots.find((s) => s.id === a.id && s.role === ar),
      y = g.slots.find((s) => s.id === b.id && s.role === br);
    if (!x || !y || x.side !== y.side) continue;
    ids.add(g.id);
    if (g.winner !== null) {
      results++;
      if (g.winner === x.side) wins++;
    }
    const allied = new Set(g.slots.filter((s) => s.side === x.side).map((s) => s.slot));
    for (const e of g.credits) {
      if (!allied.has(e.killer) || e.assists.some((s) => !allied.has(s))) continue;
      const tally = joint[e.kind];
      tally.total++;
      if (
        (e.killer === x.slot || e.assists.includes(x.slot)) &&
        (e.killer === y.slot || e.assists.includes(y.slot))
      )
        tally.joint++;
    }
  }
  const n = ids.size,
    alpha = n / (n + pairShrinkage);
  const parts = [
    { value: results ? (100 * (wins + 5)) / (results + 10) : null, weight: 30 },
    { value: joint.kills.total ? (100 * joint.kills.joint) / joint.kills.total : null, weight: 25 },
    { value: joint.objectives.total ? (100 * joint.objectives.joint) / joint.objectives.total : null, weight: 20 },
  ];
  // Style only participates in the observational composite when at least one direct measure exists.
  const observed = parts.some((p) => p.value !== null)
    ? average([...parts, { value: predicted, weight: 25 }])
    : null;
  const observedCoverage =
    observed === null
      ? 0
      : (parts.reduce((w, p) => w + (p.value === null ? 0 : p.weight), 0) + (predicted === null ? 0 : 25)) / 100;
  const combined =
    observed !== null && predicted !== null
      ? alpha * observed + (1 - alpha) * predicted
      : (observed ?? predicted ?? 50);
  const label =
    observed !== null
      ? predicted !== null
        ? "BLENDED"
        : "OBSERVED"
      : predicted !== null
        ? "PREDICTED"
        : "PRIOR_ONLY";
  return {
    a: a.id,
    b: b.id,
    roleA: ar,
    roleB: br,
    games: n,
    matchIds: [...ids].sort(),
    wins,
    results,
    ...joint,
    observed: observed === null ? null : round(observed),
    predicted,
    observedCoverage,
    styleInputs,
    combined: round(combined),
    alpha: round(alpha),
    label,
    confidence:
      observed !== null && results >= 15 && joint.kills.total && joint.objectives.total
        ? "HIGH"
        : observed !== null && results >= 5
          ? "MEDIUM"
          : "LOW",
    reason: rule?.reason ?? "Hai cầu thủ đang chọn cùng vai trò.",
  };
}
export function pairMatrix(members: Member[], games: SharedGame[]) {
  const result: Record<string, Pair> = {};
  for (let i = 0; i < members.length; i++)
    for (const b of members.slice(i + 1)) {
      const a = members[i];
      const shared = games.filter((g) => g.slots.some((s) => s.id === a.id) && g.slots.some((s) => s.id === b.id));
      for (const ar of a.eligibleRoles)
        for (const br of b.eligibleRoles) result[pairKey(a.id, ar, b.id, br)] = pairScore(a, ar, b, br, shared);
    }
  return result;
}
