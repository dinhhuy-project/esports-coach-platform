import { poolRules } from "./player-analytics";

export const scoutingVersion = "scouting-1.0.0";
export const rules = {
  cutoffMinutes: 15,
  minimum: 5,
  carry: 0.25,
  weak: 0.15,
  deficitFrequency: 0.6,
  phaseStrong: 65,
  oneTrick: poolRules.oneTrick,
  threat: { pick: 0.4, win: 0.3, performance: 0.3 },
} as const;
