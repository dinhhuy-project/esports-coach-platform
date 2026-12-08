import { roles, type Role } from "../../src/config/player-analytics";
import { lineupVersion, styleAxes, scoringWeights } from "../../src/config/lineup";
import { byKey } from "../../src/engines/player/math";
import { pairMatrix } from "../../src/engines/lineup/synergy";
import type { LineupContext, Member, RoleEvidence } from "../../src/engines/lineup/types";
export const asOf = "2026-12-07T00:00:00.000Z";
export function profile(value: number): RoleEvidence {
  return {
    asOf,
    version: "player-1.1.0",
    matchIds: [],
    sample: 20,
    valid: 20,
    limit: 50,
    patch: null,
    coverage: 1,
    confidence: "MEDIUM",
    performance: value,
    consistency: value,
    mid: { score: value, games: 20 },
    signals: byKey(styleAxes, () => ({ score: value, games: 20 })),
  };
}
export function squad(allFlex = false): LineupContext {
  const members: Member[] = Array.from({ length: 6 }, (_, i) => {
    const primaryRole = roles[i % 5],
      eligibleRoles: Role[] = allFlex ? [...roles] : [primaryRole];
    return {
      id: "p" + i,
      name: "Mẫu " + i,
      membershipId: "m" + i,
      primaryRole,
      eligibleRoles,
      profiles: byKey(eligibleRoles, () => profile(65)),
    };
  });
  return {
    asOf,
    version: lineupVersion,
    weights: scoringWeights,
    source: "DEMO",
    patch: null,
    limit: 50,
    queue: 420,
    locks: {},
    members,
    pairs: pairMatrix(members, []),
  };
}
