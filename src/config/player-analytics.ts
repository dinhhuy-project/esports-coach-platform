export const algorithmVersion = "player-1.1.0";
export const roles = ["TOP", "JUNGLE", "MID", "ADC", "SUPPORT"] as const;
export type Role = (typeof roles)[number];
export const components = ["combat", "economy", "damage", "lane", "vision", "objectives", "survival"] as const;
export type Component = (typeof components)[number];
export const phases = ["early", "mid", "late"] as const;
export const radarAxes = ["aggression", "lane", "vision", "objectives", "survival"] as const;
export const minimumCoverage = 0.6;
export const halfLifeDays = 30;
export const confidenceRules = { thresholds: [5, 15, 30], coverage: 0.8, meanRecency: 0.5 } as const;
export const poolRules = {
  signature: { games: 10, score: 80 }, comfort: { games: 5, score: 65 },
  oneTrick: { games: 10, pickRate: 0.4, peerGames: 5, gap: 5 },
} as const;
export const phaseWeights = { gold: 0.6, participation: 0.4 };
export const aggressionWeights = { combat: 0.5, damage: 0.5 };

// Provisional design bounds, not population percentiles. Units are part of the metric contract.
const reference = {
  kp: [0, 1],
  kda: [0, 6],
  gpm: [220, 520],
  cspm: [2, 10],
  dpm: [100, 950],
  share: [0.05, 0.4],
  gd15: [-2000, 2000],
  xp15: [-1500, 1500],
  cs15: [-40, 40],
  earlyKp: [0, 1],
  earlyObjectives: [0, 1],
  vpm: [0, 1.8],
  wardsPm: [0, 0.7],
  objectives: [0, 1],
  deathsPm: [0, 0.35],
} satisfies Record<string, [number, number]>;
export type Metric = keyof typeof reference;
type Weights = Record<Component, number>;
type Settings = { weights: Weights; core: Component; bounds: Partial<typeof reference> };
function weights(
  combat: number,
  economy: number,
  damage: number,
  lane: number,
  vision: number,
  objectives: number,
  survival: number,
): Weights {
  return { combat, economy, damage, lane, vision, objectives, survival };
}
export const settings: Record<Role, Settings> = {
  TOP: { weights: weights(20, 20, 15, 25, 5, 5, 10), core: "combat", bounds: { dpm: [100, 850] } },
  JUNGLE: {
    weights: weights(20, 10, 10, 15, 15, 20, 10),
    core: "combat",
    bounds: { cspm: [2, 8], dpm: [80, 750], vpm: [0, 2.4] },
  },
  MID: { weights: weights(20, 15, 25, 20, 5, 5, 10), core: "damage", bounds: { dpm: [180, 1050] } },
  ADC: {
    weights: weights(20, 25, 30, 10, 5, 5, 5),
    core: "economy",
    bounds: { gpm: [260, 560], cspm: [3, 11], dpm: [180, 1150] },
  },
  SUPPORT: {
    weights: weights(15, 5, 5, 10, 30, 20, 15),
    core: "vision",
    bounds: {
      gpm: [160, 360],
      dpm: [40, 600],
      share: [0, 0.25],
      vpm: [0, 3.5],
      wardsPm: [0, 1.2],
      cs15: [-12, 12],
    },
  },
};
export function bounds(role: Role, metric: Metric) {
  return settings[role].bounds[metric] ?? reference[metric];
}
type Part = [Metric, number];
export function componentMetrics(role: Role): Record<Component, Part[]> {
  return {
    combat: [
      ["kp", 0.6],
      ["kda", 0.4],
    ],
    economy:
      role === "SUPPORT"
        ? [["gpm", 1]]
        : [
            ["gpm", 0.6],
            ["cspm", 0.4],
          ],
    damage: [
      ["dpm", 0.6],
      ["share", 0.4],
    ],
    lane:
      role === "JUNGLE"
        ? [
            ["earlyKp", 0.6],
            ["earlyObjectives", 0.4],
          ]
        : [
            ["gd15", 0.5],
            ["xp15", 0.3],
            ["cs15", 0.2],
          ],
    vision: [
      ["vpm", 0.7],
      ["wardsPm", 0.3],
    ],
    objectives: [["objectives", 1]],
    survival: [["deathsPm", 1]],
  };
}
