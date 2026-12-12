import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { expect, it, vi } from "vitest";
import { createVerifiedPlayer } from "@/modules/players/verified";
import { riotProfileSchema, storedRank } from "@/integrations/riot/contracts";
import { testDatabaseUrl } from "../database";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ getDb: () => db }));
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });

it("creates the authorized public VN account with real avatar, level and both rank snapshots", async () => {
  const owner = await db.user.create({ data: { email: crypto.randomUUID()+"@example.test", passwordHash: "disabled" } });
  try {
    const player = await createVerifiedPlayer(owner.id, {
      displayName: "VN registration smoke", gameName: "Số 10 Cổ Điển", tagLine: "4204", platform: "VN2",
    });
    const row = await db.player.findUniqueOrThrow({ where: { id: player.id, ownerId: owner.id } });
    expect(row.puuid).toBeTruthy();
    const account = riotProfileSchema.parse(row.riotProfile);
    expect(account.profileIconId).toBeTypeOf("number");
    expect(account.summonerLevel).toBeTypeOf("number");
    expect(storedRank.parse(row.soloRank).platform).toBe("VN2");
    expect(storedRank.parse(row.flexRank).platform).toBe("VN2");
  } finally {
    await db.$transaction([db.player.deleteMany({ where: { ownerId: owner.id } }), db.user.delete({ where: { id: owner.id } })]);
    await db.$disconnect();
  }
});
