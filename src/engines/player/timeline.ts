import { bounds, phases, phaseWeights, type Role } from "@/config/player-analytics";
import { byKey, composite, normalize, ratio, sum } from "./math";
import type { Frame, Game, Slot, Value } from "./types";

const minute = 60000;
const tolerance = 5000;
function boundary(frames: Frame[], time: number) {
  let nearest: Frame | null = null;
  for (const f of frames)
    if (
      Math.abs(f.timestamp - time) <= tolerance &&
      (!nearest || Math.abs(f.timestamp - time) < Math.abs(nearest.timestamp - time))
    )
      nearest = f;
  return nearest;
}
function span(frames: Frame[], start: number, end: number) {
  const first = boundary(frames, start),
    last = boundary(frames, end);
  if (!first || !last || end - start < minute || first.timestamp >= last.timestamp) return null;
  const covered = frames.filter((f) => f.timestamp >= first.timestamp && f.timestamp <= last.timestamp);
  if (
    covered.some(
      (f, i) =>
        i > 0 && (f.timestamp <= covered[i - 1].timestamp || f.timestamp - covered[i - 1].timestamp > 75000),
    )
  )
    return null;
  return { first, last };
}
function participation(
  game: Game,
  self: Slot,
  start: number,
  end: number,
  objectives: boolean,
  includeEnd: boolean,
) {
  const allied = new Set(game.slots.filter((p) => p.side === self.side).map((p) => p.slot));
  let total = 0,
    credit = 0,
    unknown = 0;
  for (const frame of game.frames)
    for (const event of frame.events) {
      if (event.timestamp < start || (includeEnd ? event.timestamp > end : event.timestamp >= end)) continue;
      if (
        objectives ? !["ELITE_MONSTER_KILL", "BUILDING_KILL"].includes(event.type) : event.type !== "CHAMPION_KILL"
      )
        continue;
      // Only objectives/kills credited to an identified allied participant enter the denominator.
      if (!event.killerId || !allied.has(event.killerId)) continue;
      if (event.killerId !== self.slot && !event.assistingParticipantIds) {
        if (!objectives) return { value: null, observed: total, credited: credit, unknown: unknown + 1 };
        unknown++;
        continue;
      }
      total++;
      if (event.killerId === self.slot || event.assistingParticipantIds?.includes(self.slot)) credit++;
    }
  return { value: ratio(credit, total), observed: total, credited: credit, unknown };
}
function difference(a?: Value, b?: Value) {
  return a != null && b != null ? a - b : null;
}

export function laneDifferentials(game: Game, self: Slot, role: Role) {
  const snapshot = game.duration * 1000 >= 15 * minute ? boundary(game.frames, 15 * minute) : null;
  const opponents = game.slots.filter((p) => p.side !== self.side && p.role === self.role);
  const own = snapshot?.participantFrames[self.slot];
  const opp =
    opponents.length === 1 && game.slots.filter((p) => p.side === self.side && p.role === role).length === 1
      ? snapshot?.participantFrames[opponents[0].slot]
      : undefined;
  const cs = (p: typeof own) => sum([p?.minionsKilled ?? null, p?.jungleMinionsKilled ?? null]);
  return {
    gd15: difference(own?.totalGold, opp?.totalGold),
    xp15: difference(own?.xp, opp?.xp),
    cs15: difference(cs(own), cs(opp)),
  };
}

export function timelineMetrics(game: Game, self: Slot, role: Role) {
  const endTime = game.duration * 1000;
  let earlyKp: Value = null,
    earlyObjectives: Value = null;
  const phaseScores = byKey(phases, (phase) => {
    const start = (phase === "early" ? 0 : phase === "mid" ? 15 : 25) * minute;
    const end = Math.min(endTime, (phase === "early" ? 15 : phase === "mid" ? 25 : Infinity) * minute);
    const interval = span(game.frames, start, end);
    if (!interval) return null;
    const first = interval.first.participantFrames[self.slot],
      last = interval.last.participantFrames[self.slot];
    const gold = difference(last?.totalGold, first?.totalGold);
    const rate =
      gold !== null && gold >= 0
        ? ratio(gold, (interval.last.timestamp - interval.first.timestamp) / minute)
        : null;
    const inclusive = end === endTime && (phase === "late" || end < (phase === "early" ? 15 : 25) * minute);
    const kp = participation(game, self, start, end, false, inclusive).value;
    if (phase === "early") {
      earlyKp = kp;
      earlyObjectives = participation(game, self, start, end, true, inclusive).value;
    }
    return composite([
      { value: normalize(rate, bounds(role, "gpm")), weight: phaseWeights.gold },
      { value: normalize(kp, [0, 1]), weight: phaseWeights.participation },
    ]).score;
  });
  const objectiveEvidence = span(game.frames, 0, endTime)
    ? participation(game, self, 0, endTime, true, true)
    : { value: null, observed: 0, credited: 0, unknown: 0 };
  return {
    phases: phaseScores,
    ...laneDifferentials(game, self, role),
    earlyKp,
    earlyObjectives,
    objectives: objectiveEvidence.value,
    objectiveEvidence,
  };
}
