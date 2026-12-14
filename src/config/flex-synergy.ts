// Provisional, versioned heuristic for same-side Flex subgroups. Not a win probability.
export const flexRules={
 version:"flex-synergy-1.0.0",
 maximumPlayers:5,
 minimumCoverage:.6,
 shrinkage:10,
 observedWeights:{result:30,kills:35,objectives:35},
} as const;
