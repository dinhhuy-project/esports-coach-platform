import type { Prisma } from "../../src/generated/prisma/client";

export { demoChampions, draftDemoChampions, fearlessDemoChampions } from "../../src/config/demo-champions";

export async function insertDemoChampions(tx: Prisma.TransactionClient, champions: ReadonlyArray<readonly [number, string]>) {
  // Acquire catalog keys in the same order as the Riot catalog importer.
  const data = champions.map(([id, name]) => ({ id, name, slug: name, catalogVersion: "DEMO" }))
    .sort((a, b) => a.id - b.id);
  await tx.champion.createMany({ data, skipDuplicates: true });
}
