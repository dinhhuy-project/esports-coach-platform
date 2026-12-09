export const demoChampions = [
  [86, "Garen"],
  [19, "Warwick"],
  [1, "Annie"],
  [22, "Ashe"],
  [89, "Leona"],
  [24, "Jax"],
  [254, "Vi"],
  [103, "Ahri"],
  [51, "Caitlyn"],
  [40, "Janna"],
] as const;

// Additional canonical IDs give a fresh DEMO lineup a complete Standard draft catalog.
export const draftDemoChampions = [
  ...demoChampions,
  [2, "Olaf"],
  [3, "Galio"],
  [4, "Twisted Fate"],
  [5, "Xin Zhao"],
  [6, "Urgot"],
  [7, "LeBlanc"],
  [8, "Vladimir"],
  [9, "Fiddlesticks"],
  [10, "Kayle"],
  [11, "Master Yi"],
] as const;
