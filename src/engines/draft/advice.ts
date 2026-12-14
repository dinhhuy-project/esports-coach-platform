import {
  adviceVersion,
  capabilities,
  capabilityLabels,
  championTag,
  weights,
  type CatalogEntry,
} from "@/config/draft-advice";
import { sampleConfidence } from "@/engines/player/math";
import { roles, type Role } from "@/config/player-analytics";
import type { Focus, TacticalPlan } from "@/engines/tactics/types";
import { analyzeComposition, composition } from "./composition";
import { otherSide, picked, standardTurns, type DraftSide, type DraftState } from "./standard";

const confidenceLabels = {
  INSUFFICIENT: "chưa đủ mẫu",
  LOW: "thấp",
  MEDIUM: "trung bình",
  HIGH: "cao",
} as const;
type Pool = { id: number; games: number };
type Starter = { role: Role; name: string; pool: Pool[]; sample: number };
type Threat = {
  role: Role;
  name: string;
  id: number;
  games: number;
  sample: number;
  threat: number | null;
  confidence: keyof typeof confidenceLabels;
};
export type AdviceContext = {
  starters: Starter[];
  threats: Threat[];
  focus: Focus;
  source: string;
  queue?:420|440;
  asOf: string;
  patch: string | null;
  scoutingUse: TacticalPlan["scoutingUse"];
  scoutingAt: string | null;
};
export function adviceContext(plan: TacticalPlan): AdviceContext {
  return {
    starters: roles.map((role) => {
      const p = plan.home.starters[role];
      return { role, name: p.name, pool: p.profile?.championPool ?? [], sample: p.profile?.sample ?? 0 };
    }),
    threats:
      plan.scoutingUse === "COMPARABLE"
        ? (plan.opponent?.players ?? []).flatMap((p) =>
            p.roles.flatMap((r) =>
              r.threats.map((c) => ({
                name: p.name,
                role: r.role,
                id: c.id,
                games: c.games,
                sample: r.sample,
                threat: c.threat,
                confidence: c.confidence,
              })),
            ),
          )
        : [],
    focus: plan.strategy.primary.focus,
    source: plan.home.source,
    queue:plan.home.queue??420,
    asOf: plan.home.asOf,
    patch: plan.home.patch,
    scoutingUse: plan.scoutingUse,
    scoutingAt: plan.opponent?.asOf ?? null,
  };
}
type Board = DraftState & {
  ownSide: DraftSide;
  catalog: CatalogEntry[];
  series: { locks: { championId: number }[]; invalidated: unknown } | null;
};
type Part = { label: string; value: number | null; weight: number };
export type Suggestion = {
  id: number;
  name: string;
  role: Role;
  player: string;
  score: number;
  coverage: number;
  sample: number;
  reason: string;
  cost: number | null;
  parts: Part[];
  basis: string[];
};
function rank(parts: Part[]) {
  const used = parts.filter((p) => p.value !== null);
  const coverage = used.reduce((s, p) => s + p.weight, 0);
  if (!coverage) return null;
  return { coverage, score: used.reduce((s, p) => s + p.weight * p.value!, 0) / coverage };
}
const part = (label: string, weight: number, value: number | null): Part => ({ label, weight, value });
function fit(c: CatalogEntry, focus: Focus) {
  const t = championTag(c);
  if (!t || focus === "BALANCED") return null;
  const matches =
    focus === "SCALE"
      ? t.phase === "Cuối" || t.traits.includes("peel")
      : focus === "TEMPO"
        ? t.phase === "Đầu"
        : focus === "RIVER"
          ? t.traits.includes("engage") || t.traits.includes("frontline")
          : t.traits.includes("mobility") || t.traits.includes("engage");
  return matches ? 100 : 0;
}
function possibleSlots(
  ids: number[],
  assigned: Partial<Record<Role, number>>,
  eligible: (id: number) => Role[],
) {
  // Enumerate all injective placements of existing picks (at most 5!). Unknown unassigned picks
  // can occupy a slot hypothetically, but never establish a role for a new recommendation.
  const occupied = new Set(roles.filter((r) => assigned[r] !== undefined));
  const pending = ids.filter((id) => !Object.values(assigned).includes(id));
  const open = new Set<Role>();
  function visit(index: number) {
    if (index === pending.length) {
      for (const r of roles) if (!occupied.has(r)) open.add(r);
      return;
    }
    const known = eligible(pending[index]);
    for (const r of known.length ? known : roles) {
      if (occupied.has(r)) continue;
      occupied.add(r);
      visit(index + 1);
      occupied.delete(r);
    }
  }
  visit(0);
  return open;
}
export function draftAdvice(board: Board, ctx: AdviceContext) {
  const home = board.ownSide,
    enemy = otherSide(home);
  const ownIds = picked(board.actions, home),
    enemyIds = picked(board.actions, enemy);
  const own = composition(ownIds, board.assignments[home], board.catalog);
  const analysis = analyzeComposition(own, composition(enemyIds, board.assignments[enemy], board.catalog));
  const picks: Suggestion[] = [],
    bans: Suggestion[] = [];
  const turn = standardTurns[board.actions.length];
  const result = { version: adviceVersion, analysis, picks, bans, turn };
  if (!turn || turn.side !== home || board.series?.invalidated) return result;
  const byId = new Map(board.catalog.map((c) => [c.id, c]));
  const unavailable = new Set([
    ...board.actions.map((a) => a.championId),
    ...(board.series?.locks ?? []).map((l) => l.championId),
  ]);
  function eligible(id: number, isHome: boolean) {
    const observed = isHome
      ? ctx.starters.filter((s) => s.pool.some((p) => p.id === id && p.games > 0)).map((s) => s.role)
      : ctx.threats.filter((t) => t.id === id && t.games > 0).map((t) => t.role);
    return [...new Set([...(championTag(byId.get(id))?.roles ?? []), ...observed])];
  }
  const forHome = turn.kind === "PICK";
  const open = possibleSlots(forHome ? ownIds : enemyIds, board.assignments[forHome ? home : enemy], (id) =>
    eligible(id, forHome),
  );
  const ownOpen = forHome ? open : possibleSlots(ownIds, board.assignments[home], (id) => eligible(id, true));
  const needs = capabilities.filter((k) => k !== "mobility" && own.traits[k] === 0);
  const compare = (a: Suggestion, b: Suggestion) =>
    b.score - a.score ||
    b.coverage - a.coverage ||
    b.sample - a.sample ||
    a.id - b.id ||
    roles.indexOf(a.role) - roles.indexOf(b.role) ||
    (a.player < b.player ? -1 : a.player > b.player ? 1 : 0);
  for (const c of board.catalog) {
    if (unavailable.has(c.id)) continue;
    const slots = eligible(c.id, forHome).filter((r) => open.has(r));
    if (!slots.length) continue;
    const tag = championTag(c);
    if (forHome) {
      for (const role of slots) {
        const s = ctx.starters.find((s) => s.role === role);
        if (!s) continue;
        const games = s.pool.find((p) => p.id === c.id)?.games ?? 0;
        const w = weights.pick;
        const parts = [
          part("Kinh nghiệm", w.mastery, games ? Math.min(100, 10 * games) : null),
          part("Phù hợp chiến thuật", w.fit, fit(c, ctx.focus)),
          part(
            "Bổ sung đội hình",
            w.need,
            tag && !own.unknown.length && needs.length
              ? (100 * needs.filter((k) => tag.traits.includes(k)).length) / needs.length
              : null,
          ),
          part("Kèo đối đầu", w.matchup, null),
          part("Linh hoạt", w.flex, tag ? Math.min(100, slots.length * 50) : null),
        ];
        const rating = rank(parts);
        if (!rating) continue;
        const complements = tag && !own.unknown.length ? needs.filter((k) => tag.traits.includes(k)) : [];
        picks.push({
          ...rating,
          id: c.id,
          name: c.name,
          role,
          player: s.name,
          sample: games,
          cost: null,
          parts,
          basis: [
            "Vai trò còn phương án xếp · " + slots.join(", "),
            ...(complements.length
              ? ["Bổ sung " + complements.map((k) => capabilityLabels[k].toLowerCase()).join(", ")]
              : []),
          ],
          reason: games
            ? games +
              " trận với tướng này trong " +
              s.sample +
              " trận theo vai trò · tin cậy theo cỡ mẫu " +
              confidenceLabels[sampleConfidence(games)]
            : "Vai trò theo bộ nhãn, chưa có mẫu cá nhân cho tướng này",
        });
      }
    } else {
      const usage = ctx.starters
        .filter((s) => ownOpen.has(s.role) && s.sample > 0 && s.pool.length)
        .map((s) => ({
          name: s.name,
          role: s.role,
          games: s.pool.find((p) => p.id === c.id)?.games ?? 0,
          sample: s.sample,
        }))
        .sort((a, b) => b.games / b.sample - a.games / a.sample);
      const top = usage[0];
      const cost = top ? Math.min(1, top.games / top.sample) * weights.maxBanCost : null;
      const rows: Suggestion[] = [];
      for (const t of ctx.threats.filter((t) => t.id === c.id && t.games > 0 && slots.includes(t.role))) {
        const w = weights.ban;
        const parts = [
          part("Đe dọa", w.threat, t.threat),
          part("Kinh nghiệm đối thủ", w.mastery, Math.min(100, 10 * t.games)),
          part("Kèo đối đầu", w.matchup, null),
          part("Tranh công cụ chiến thuật", w.fit, fit(c, ctx.focus)),
        ];
        const rating = rank(parts)!;
        rows.push({
          ...rating,
          score: Math.max(0, rating.score - (cost ?? 0)),
          id: c.id,
          name: c.name,
          role: t.role,
          player: t.name,
          sample: t.games,
          cost,
          parts,
          basis: top
            ? [
                "Bể tướng đội nhà · " +
                  top.name +
                  " (" +
                  top.role +
                  "), " +
                  top.games +
                  "/" +
                  top.sample +
                  " trận",
              ]
            : [],
          reason: t.games + "/" + t.sample + " trận Solo/Duo · độ tin cậy " + confidenceLabels[t.confidence],
        });
      }
      if (rows.length) bans.push(rows.sort(compare)[0]);
    }
  }
  picks.sort(compare);
  bans.sort(compare);
  return result;
}
