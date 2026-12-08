import type { Role } from "./player-analytics";
export const lineupVersion = "lineup-1.1.0";
export const dimensions = ["performance", "synergy", "consistency", "early", "mid", "vision"] as const;
export type Dimension = (typeof dimensions)[number];
export const objectives = ["DEFAULT", "EARLY", "CONTROL"] as const;
export type Objective = (typeof objectives)[number];
export const objectiveWeights: Record<Objective, Record<Dimension, number>> = {
  DEFAULT: { performance: 35, synergy: 35, consistency: 20, early: 5, mid: 3, vision: 2 },
  EARLY: { performance: 25, synergy: 25, consistency: 10, early: 35, mid: 3, vision: 2 },
  CONTROL: { performance: 20, synergy: 25, consistency: 15, early: 5, mid: 15, vision: 20 },
};
export const styleAxes = ["early", "late", "lane", "vision", "objectives", "survival", "aggression"] as const;
export type StyleAxis = (typeof styleAxes)[number];
type Rule = { a: Role; b: Role; left: StyleAxis; right: StyleAxis; weight: number; reason: string };
export const pairRules: Rule[] = [
  {
    a: "ADC",
    b: "SUPPORT",
    left: "survival",
    right: "vision",
    weight: 22,
    reason: "Khả năng giữ mạng của xạ thủ kết hợp kiểm soát tầm nhìn của hỗ trợ.",
  },
  {
    a: "JUNGLE",
    b: "MID",
    left: "early",
    right: "lane",
    weight: 20,
    reason: "Nhịp đầu trận của rừng kết hợp khả năng kiểm soát đường giữa.",
  },
  {
    a: "JUNGLE",
    b: "TOP",
    left: "early",
    right: "lane",
    weight: 12,
    reason: "Áp lực sớm của rừng kết hợp khả năng kiểm soát đường trên.",
  },
  {
    a: "JUNGLE",
    b: "SUPPORT",
    left: "objectives",
    right: "vision",
    weight: 10,
    reason: "Tham gia mục tiêu của rừng kết hợp tầm nhìn hỗ trợ.",
  },
  {
    a: "MID",
    b: "SUPPORT",
    left: "aggression",
    right: "vision",
    weight: 8,
    reason: "Xu hướng giao tranh của đường giữa kết hợp tầm nhìn hỗ trợ.",
  },
  {
    a: "JUNGLE",
    b: "ADC",
    left: "objectives",
    right: "late",
    weight: 6,
    reason: "Khả năng tham gia mục tiêu của rừng kết hợp sức mạnh cuối trận của xạ thủ.",
  },
  {
    a: "TOP",
    b: "MID",
    left: "lane",
    right: "early",
    weight: 6,
    reason: "Kiểm soát đường trên kết hợp nhịp đầu trận của đường giữa.",
  },
  {
    a: "MID",
    b: "ADC",
    left: "lane",
    right: "late",
    weight: 6,
    reason: "Khả năng kiểm soát đường giữa kết hợp sức mạnh cuối trận của xạ thủ.",
  },
  {
    a: "TOP",
    b: "ADC",
    left: "survival",
    right: "late",
    weight: 5,
    reason: "Khả năng giữ mạng đường trên kết hợp sức mạnh cuối trận của xạ thủ.",
  },
  {
    a: "TOP",
    b: "SUPPORT",
    left: "aggression",
    right: "vision",
    weight: 5,
    reason: "Xu hướng giao tranh đường trên kết hợp tầm nhìn hỗ trợ.",
  },
];
export const pairShrinkage = 10;
export const scoringWeights = {
  objectives: objectiveWeights,
  pairs: pairRules.map(({ a, b, weight }) => ({ a, b, weight })),
};
export const minimumRoleGames = 5;
export const objectiveLabels = { DEFAULT: "Cân bằng", EARLY: "Áp lực đầu trận", CONTROL: "Kiểm soát bản đồ" };
