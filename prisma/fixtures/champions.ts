import type { Prisma } from "../../src/generated/prisma/client";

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

export async function insertDemoChampions(tx: Prisma.TransactionClient, champions: ReadonlyArray<readonly [number, string]>) {
  // Acquire catalog keys in the same order as the Riot catalog importer.
  const data = champions.map(([id, name]) => ({ id, name, slug: name, catalogVersion: "DEMO" }))
    .sort((a, b) => a.id - b.id);
  await tx.champion.createMany({ data, skipDuplicates: true });
}
