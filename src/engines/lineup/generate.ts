import {matchWindow} from "@/config/match-window";
import { roles, minimumCoverage, type Role } from "@/config/player-analytics";
import { dimensions, objectives, minimumRoleGames, type Objective } from "@/config/lineup";
import { byKey, composite, round } from "@/engines/player/math";
import type { LineupContext, Locks, Member, Option, RoleEvidence } from "./types";
import { pairKey } from "./synergy";

export function lockProblem(members: Member[], locks: Locks) {
  const values = Object.values(locks);
  if (new Set(values).size !== values.length) return "Một cầu thủ bị khóa vào nhiều vị trí.";
  for (const [slot, id] of Object.entries(locks)) {
    const m = members.find((p) => p.id === id);
    if (!m) return "Cầu thủ được khóa không thuộc roster hiện tại.";
    if (slot !== "BENCH" && !m.eligibleRoles.includes(slot as Role))
      return "Vai trò khóa nằm ngoài vai trò HLV khai báo.";
  }
  return null;
}
function summarize(values: (number | null)[]) {
  const { score, coverage } = composite(values.map((value) => ({ value, weight: 1 })));
  return { score: score === null ? null : round(score), coverage: round(coverage) };
}
function evaluate(ctx: LineupContext, starters: Record<Role, string>, bench: string): Option {
  const pairRules = ctx.weights.pairs;
  const supported = (s: RoleEvidence["mid"]) => (s.games >= minimumRoleGames ? s.score : null);
  const profiles = roles.map((r) => ctx.members.find((m) => m.id === starters[r])?.profiles[r]);
  const usable = profiles.map((p) => (p && p.valid >= minimumRoleGames ? p : null));
  const teamMean = (read: (p: RoleEvidence) => number | null) =>
    summarize(usable.map((p) => (p ? read(p) : null)));
  const keys = pairRules.map((r) => pairKey(starters[r.a], r.a, starters[r.b], r.b));
  const pairs = keys.map((k) => ctx.pairs[k]);
  const synergy = composite(
    pairs.map((p, i) => ({ value: p.label === "PRIOR_ONLY" ? null : p.combined, weight: pairRules[i].weight })),
  );
  const parts = {
    performance: teamMean((p) => p.performance),
    synergy: { score: synergy.score === null ? null : round(synergy.score), coverage: round(synergy.coverage) },
    consistency: teamMean((p) => p.consistency),
    early: teamMean((p) => supported(p.signals.early)),
    mid: teamMean((p) => supported(p.mid)),
    vision: teamMean((p) =>
      supported(p.signals.vision) === null || supported(p.signals.objectives) === null
        ? null
        : (p.signals.vision.score! + p.signals.objectives.score!) / 2,
    ),
  };
  const ratings = byKey(objectives, (o) => {
    const weights = ctx.weights.objectives[o];
    const coverage = dimensions.reduce(
      (n, d) => n + ((parts[d].score === null ? 0 : parts[d].coverage) * weights[d]) / 100,
      0,
    );
    const { score } = composite(dimensions.map((d) => ({ value: parts[d].score, weight: weights[d] })));
    return {
      score:
        score !== null && parts.performance.score !== null && coverage + 1e-10 >= minimumCoverage
          ? round(score)
          : null,
      coverage: round(coverage),
    };
  });
  const profileCount = usable.filter(Boolean).length,
    observedPairs = pairs.filter((p) => p.observed !== null).length;
  return {
    key: roles.map((r) => starters[r]).join("/"),
    starters: { ...starters },
    bench,
    pairKeys: keys,
    observedPairs,
    profileCount,
    dimensions: parts,
    late: teamMean((p) => supported(p.signals.late)),
    ratings,
    confidence:
      profileCount === 5 &&
      pairs.filter((p) => p.confidence === "HIGH").length >= 6 &&
      usable.every((p) => p?.confidence === "HIGH")
        ? "HIGH"
        : profileCount >= 4 &&
            usable.filter((p) => p?.confidence === "MEDIUM" || p?.confidence === "HIGH").length >= 3
          ? "MEDIUM"
          : "LOW",
  };
}
export function generate(ctx: LineupContext): { options: Option[]; reason: string | null } {
  if(ctx.limit>matchWindow || ctx.members.some(m=>Object.values(m.profiles).some(p=>p && p.limit>matchWindow)))
    throw new RangeError("Regenerate lineup evidence with the current match window.");
  const members = [...ctx.members].sort((a, b) => (a.id < b.id ? -1 : 1));
  if (members.length !== 6 || new Set(members.map((p) => p.id)).size !== 6)
    return { options: [], reason: "Cần đúng sáu cầu thủ khác nhau trong đội nhà." };
  const problem = lockProblem(members, ctx.locks);
  if (problem) return { options: [], reason: problem };
  const lockedSlot = new Map(Object.entries(ctx.locks).map(([slot, player]) => [player, slot]));
  const eligible = byKey(roles, (role) =>
    members.filter(
      (m) =>
        m.eligibleRoles.includes(role) &&
        (!ctx.locks[role] || ctx.locks[role] === m.id) &&
        (!lockedSlot.has(m.id) || lockedSlot.get(m.id) === role),
    ),
  );
  const options: Option[] = [],
    used = new Set<string>(),
    assignment = {} as Record<Role, string>;
  function visit(i: number) {
    if (i === roles.length) {
      const bench = members.find((p) => !used.has(p.id))!;
      options.push(evaluate(ctx, assignment, bench.id));
      return;
    }
    const role = roles[i];
    for (const m of eligible[role]) {
      if (used.has(m.id)) continue;
      assignment[role] = m.id;
      used.add(m.id);
      visit(i + 1);
      used.delete(m.id);
    }
  }
  visit(0);
  if (!options.length) {
    // A deficient subset explains an impossible matching even when each role has a candidate.
    const subsets = roles.reduce<Role[][]>((sets, r) => [...sets, ...sets.map((s) => [...s, r])], [[]]);
    for (const subset of subsets.sort((a, b) => a.length - b.length)) {
      const count = new Set(subset.flatMap((role) => eligible[role].map((m) => m.id))).size;
      if (count < subset.length)
        return {
          options,
          reason:
            subset.join(" / ") +
            " cần " +
            subset.length +
            " cầu thủ khác nhau, hiện có " +
            count +
            " người phù hợp sau khi khóa.",
        };
    }
  }
  return { options, reason: null };
}
export function ranked<T extends Option>(options: T[], objective: Objective): T[] {
  return [...options].sort((a, b) => {
    const x = a.ratings[objective],
      y = b.ratings[objective];
    if ((x.score === null) !== (y.score === null)) return x.score === null ? 1 : -1;
    if (x.score !== null && y.score !== null) {
      const diff = y.coverage - x.coverage || y.score - x.score;
      if (diff) return diff;
    }
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
  });
}
export function comparison(option: Option, baseline: Option) {
  const delta = (a: number | null, b: number | null) => (a === null || b === null ? null : round(a - b));
  return {
    dimensions: byKey(dimensions, (d) => delta(option.dimensions[d].score, baseline.dimensions[d].score)),
    objectives: byKey(objectives, (o) => delta(option.ratings[o].score, baseline.ratings[o].score)),
  };
}
