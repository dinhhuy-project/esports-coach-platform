import { roles, type Role } from "@/config/player-analytics";
import { byKey, sampleConfidence } from "@/engines/player/math";
import type { Confirmation } from "@/engines/lineup/types";
import type { Report } from "@/engines/scouting/report";
import {
  confirmedDraftSchema,
  planSchema,
  tacticsVersion,
  type ConfirmedDraft,
  type RuleMatch,
  type TacticalPlan,
} from "./types";
import { analyzeComposition, composition } from "@/engines/draft/composition";
import type { CatalogEntry } from "@/config/draft-advice";
import { roleActions, rules, thresholds as t } from "./rules";

const levels = ["INSUFFICIENT", "LOW", "MEDIUM", "HIGH"] as const;
type Evidence = { text: string; games: number; score: number; confidence: RuleMatch["confidence"] };
type Axis = "early" | "late" | "vision" | "objectives";
const stable = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
type ScoutInput = { id: string; report: Report };
export function evaluateTactics(
  lineup: Confirmation,
  scouting: ScoutInput | null,
  generatedAt: string,
  draft: ConfirmedDraft | null = null,
  catalog: CatalogEntry[] = [],
  previousLocks?: number[],
): TacticalPlan {
  const assignments = new Set([...Object.values(lineup.option.starters), lineup.option.bench]);
  if (
    assignments.size !== 6 ||
    new Set(lineup.members.map((m) => m.id)).size !== 6 ||
    lineup.members.some((m) => !assignments.has(m.id)) ||
    lineup.confirmedAt > generatedAt ||
    lineup.asOf > generatedAt ||
    (scouting && (scouting.report.opponentId !== lineup.opponentId || scouting.report.asOf > generatedAt))
  )
    throw Error("Inconsistent tactical snapshots");
  if (
    draft &&
    (draft.preparationId !== lineup.preparationId ||
      draft.optionId !== lineup.optionId ||
      !confirmedDraftSchema.safeParse(draft).success)
  )
    throw Error("Draft assignments do not belong to the confirmed lineup");

  const starters = byKey(roles, (role) => {
    const member = lineup.members.find((m) => m.id === lineup.option.starters[role]);
    if (!member?.eligibleRoles.includes(role)) throw Error("Invalid confirmed role assignment");
    return { id: member.id, name: member.name, profile: member.profiles[role] ?? null };
  });
  const strengths: string[] = [],
    weaknesses: string[] = [];
  const signal = (role: Role, axis: Axis, minimum: number): Evidence | null => {
    const profile = starters[role].profile,
      s = profile?.signals[axis];
    if (
      !profile ||
      profile.valid < t.games ||
      profile.confidence === "INSUFFICIENT" ||
      profile.coverage < t.coverage ||
      !s ||
      s.games < t.games ||
      s.score === null ||
      s.score < minimum
    )
      return null;
    const label = { early: "đầu trận", late: "cuối trận", vision: "tầm nhìn", objectives: "mục tiêu" }[axis];
    return {
      text: `${role} · ${label} ${s.score} điểm / ${s.games} trận`,
      games: s.games,
      score: s.score,
      confidence: profile.confidence,
    };
  };
  for (const role of roles) {
    const p = starters[role].profile;
    if (
      !p ||
      p.valid < t.games ||
      p.coverage < t.coverage ||
      p.confidence === "INSUFFICIENT" ||
      p.performance === null
    )
      continue;
    const text = `${role} · hiệu suất ${p.performance} điểm / ${p.valid} trận có điểm`;
    if (p.performance >= t.strong) strengths.push(text);
    if (p.performance <= t.weak) weaknesses.push(text);
  }
  const report = scouting?.report;
  const scoutingUse = !report
    ? "MISSING"
    : report.filters.source !== lineup.source
      ? "SOURCE_MISMATCH"
      : report.filters.patch !== lineup.patch
        ? "PATCH_MISMATCH"
        : report.version === "scouting-1.0.0" && report.filters.source === "RIOT"
          ? "LEGACY_RIOT"
          : "COMPARABLE";
  const opponent = report
    ? {
        name: report.name,
        opponentId: report.opponentId,
        filters: report.filters,
        version: report.version,
        asOf: report.asOf,
        team: report.team,
        players: report.players.map((p) => ({
          id: p.id,
          name: p.name,
          declaredRole: p.declaredRole,
          roles: p.roles.map(({ evidence, ...observation }) => ({
            ...observation,
            matchIds: evidence.map((e) => e.id),
          })),
        })),
      }
    : null;
  const matches: (RuleMatch & { sample: number; fit: number })[] = [];
  function add(rule: (typeof rules)[keyof typeof rules], evidence: (Evidence | null)[]) {
    const rows = evidence.filter(
      (e): e is Evidence => e !== null && e.games >= t.games && e.confidence !== "INSUFFICIENT",
    );
    if (!rows.length || rows.length !== evidence.length) return;
    const sample = Math.min(...rows.map((e) => e.games));
    matches.push({
      ...rule,
      sample,
      fit: Math.min(...rows.map((e) => e.score)),
      evidence: rows.map((e) => e.text),
      confidence:
        levels[
          Math.min(levels.indexOf(sampleConfidence(sample)), ...rows.map((e) => levels.indexOf(e.confidence)))
        ],
    });
  }
  const early = roles.map((role) => signal(role, "early", t.dominant)).filter((e) => e !== null);
  const late = roles.map((role) => signal(role, "late", t.strong)).filter((e) => e !== null);
  if (late.length >= 3) add(rules.R06, late);
  for (const p of scoutingUse === "COMPARABLE" ? opponent!.players : []) {
    for (const row of p.roles) {
      if (row.sample < t.games || row.coverage < t.coverage || row.confidence === "INSUFFICIENT") continue;
      const metric = (text: string, games: number, score: number): Evidence => ({
        text: `${p.name} (${row.role}, Solo/Duo) · ${text}`,
        games,
        score,
        confidence: row.confidence,
      });
      if (
        row.role === "ADC" &&
        row.hypothesis === "CARRY" &&
        row.resourceGames >= t.games &&
        row.goldShare !== null &&
        row.damageShare !== null
      )
        add(rules.R02, [
          metric(
            `giả thuyết chủ lực, vàng ${Math.round(row.goldShare * 100)}%, sát thương ${Math.round(row.damageShare * 100)}% / ${row.resourceGames} trận`,
            row.resourceGames,
            100,
          ),
          signal("ADC", "early", t.support),
          signal("MID", "early", t.support),
        ]);
      if (row.role === "TOP" && row.laneWeakness && row.medianGd15 !== null && row.deficit.total >= t.games)
        add(rules.R03, [
          metric(
            `GD15 trung vị ${row.medianGd15}, âm ${row.deficit.count}/${row.deficit.total} trận`,
            row.deficit.total,
            100,
          ),
          signal("TOP", "early", t.support),
          signal("JUNGLE", "early", t.support),
        ]);
      const end = row.phases.late;
      if (early.length >= 3 && end.games >= t.games && end.score !== null && end.score >= t.dominant)
        add(rules.R01, [
          ...early,
          metric(`cuối trận ${end.score} điểm / ${end.games} trận`, end.games, end.score),
        ]);
      if (!draft)
        for (const c of row.threats) {
          if (c.oneTrick && c.threat !== null && c.confidence !== "INSUFFICIENT")
            add(rules.R07, [
              {
                ...metric(
                  `${c.name}, đe dọa ${c.threat} / ${c.games} trận`,
                  Math.min(c.scoredGames, c.knownResults),
                  c.threat,
                ),
                confidence: c.confidence,
              },
            ]);
        }
    }
  }
  for (const pair of lineup.pairs) {
    if (
      pair.games < t.games ||
      pair.observed === null ||
      pair.observed < t.strong ||
      pair.observedCoverage < t.coverage ||
      pair.combined < t.strong
    )
      continue;
    const r = [pair.roleA, pair.roleB];
    const rule =
      r.includes("MID") && r.includes("JUNGLE")
        ? rules.R04
        : r.includes("ADC") && r.includes("SUPPORT")
          ? rules.R05
          : null;
    if (rule)
      add(rule, [
        {
          text: `${r.join("–")} · ${pair.games} trận chung, quan sát ${pair.observed}, phối hợp ${pair.combined}`,
          score: pair.combined,
          games: pair.games,
          confidence: pair.confidence,
        },
      ]);
  }
  add(rules.R11, [signal("SUPPORT", "vision", t.strong), signal("JUNGLE", "objectives", t.strong)]);
  matches.sort(
    (a, b) =>
      levels.indexOf(b.confidence) - levels.indexOf(a.confidence) ||
      b.sample - a.sample ||
      b.fit - a.fit ||
      b.priority - a.priority ||
      stable(a.id, b.id) ||
      stable(a.evidence.join("|"), b.evidence.join("|")),
  );
  const unique = matches.filter((m, i) => matches.findIndex((other) => other.id === m.id) === i);
  const candidates = unique.filter((m) => m.group === "STRATEGY");
  const primary: RuleMatch = candidates[0] ?? {
    ...rules.fallback,
    sample: null,
    fit: null,
    confidence: "INSUFFICIENT",
    evidence: ["Chưa có bộ tín hiệu đạt ngưỡng của một luật chiến lược."],
  };
  const plan = planSchema.parse({
    version: tacticsVersion,
    generatedAt,
    preparationId: lineup.preparationId,
    optionId: lineup.optionId,
    scoutingId: scouting?.id ?? null,
    home: {
      source: lineup.source,
      queue:lineup.queue,flexEvidence:lineup.flexEvidence,coachNote:lineup.coachNote,
      patch: lineup.patch,
      limit: lineup.limit,
      objective: lineup.objective,
      lineupVersion: lineup.version,
      asOf: lineup.asOf,
      confirmedAt: lineup.confirmedAt,
      starters,
      pairs: lineup.pairs,
      dimensions: lineup.option.dimensions,
      strengths,
      weaknesses,
      composition: draft ? { stage: "CONFIRMED", draft } : { stage: "POTENTIAL" },
    },
    opponent,
    scoutingUse,
    strategy: {
      primary,
      alternatives: candidates.slice(1),
      secondary: unique.filter((m) => m.group === "DRAFT_NOTE"),
    },
    tasks: byKey(roles, (role) => ({
      playerId: starters[role].id,
      focus: primary.focus,
      ruleId: primary.id,
      action: roleActions[primary.focus][role],
      condition: primary.condition,
      reason: primary.evidence.join(" · "),
      fallback: primary.fallback,
    })),
  });
  return draft ? annotateComposition(plan, draft, catalog, previousLocks) : plan;
}

export function annotateComposition(
  plan: TacticalPlan,
  draft: ConfirmedDraft,
  catalog: CatalogEntry[],
  previousLocks?: number[],
): TacticalPlan {
  const analysis = analyzeComposition(
    composition(Object.values(draft.own), draft.own, catalog),
    composition(draft.opponentPicks ?? Object.values(draft.opponent), draft.opponent, catalog),
  );
  if (previousLocks && plan.scoutingUse === "COMPARABLE" && plan.opponent) {
    const blocked = new Set(previousLocks);
    const available = new Set(catalog.map((c) => c.id).filter((id) => !blocked.has(id)));
    const depth = (pool: { id: number; games: number }[]) =>
      pool.filter((c) => c.games >= 3 && available.has(c.id)).length;
    for (const role of roles) {
      const home = plan.home.starters[role].profile;
      const opponents = plan.opponent.players.filter((p) => p.declaredRole === role);
      if (!home?.championPool || home.sample < 10 || opponents.length !== 1) continue;
      const other = opponents[0].roles.find((r) => r.role === role);
      if (!other || other.sample < 10) continue;
      const ownDepth = depth(home.championPool),
        enemyDepth = depth(other.threats);
      if (enemyDepth > 0 && ownDepth >= enemyDepth + 2)
        analysis.notes.push({
          id: "R12",
          role,
          text:
            role +
            " · Trước ván, có " +
            ownDepth +
            " tướng còn dùng được đã chơi từ 3 trận trong " +
            home.sample +
            (plan.home.queue===440?" trận Linh hoạt. ":" trận Solo/Duo. ") +
            opponents[0].name +
            " có " +
            enemyDepth +
            " trong " +
            other.sample +
            " trận cùng vai trò. Có thể giữ lựa chọn linh hoạt khi chuẩn bị kịch bản.",
        });
    }
  }
  return {
    ...plan,
    version: tacticsVersion,
    analysis,
    tasks: byKey(roles, (role) => ({
      ...plan.tasks[role],
      action: [
        plan.tasks[role].action,
        ...analysis.notes.filter((n) => n.role === role).map((n) => n.id + " · " + n.text),
      ].join(" "),
    })),
  };
}
