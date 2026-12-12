import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { expect, it, vi } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { SyncService } from "@/modules/sync/service";
import { AnalyticsService } from "@/modules/analytics/service";
import { refreshRiotProfile } from "@/modules/players/riot-profile";
import { testDatabaseUrl } from "../database";

vi.mock("server-only", () => ({}));

it("reads the public VN player's account and independently imports one recent match per ranked queue", async () => {
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
  const owner = await db.user.create({ data: { email: crypto.randomUUID() + "@example.test", passwordHash: "disabled" } });
  const ownerId = owner.id;
  try {
    const player = await db.player.create({ data: { ownerId, displayName: "VN ranked smoke", platform: "VN2",
      gameName: "Số 10 Cổ Điển", tagLine: "4204" } });
    const sync = new SyncService(db), profiles = new AnalyticsService(db);
    for (const queueId of [420, 440] as const) {
      let job = await sync.create(ownerId, player.id, 1, queueId);
      for (let attempt = 0; attempt < 6 && ["PENDING", "PAUSED"].includes(job.status); attempt++) {
        const wait = job.retryAt ? Math.max(0, Date.parse(job.retryAt) - Date.now() + 25) : 0;
        if (wait > 60000) throw new Error("Live job paused: " + job.errorCode);
        if (wait) await new Promise((r) => setTimeout(r, wait));
        job = await sync.run(ownerId, job.id);
      }
      expect(["COMPLETED", "PARTIAL"], job.errorCode ?? job.status).toContain(job.status);
      await profiles.refresh(ownerId, player.id, { source: "RIOT", queueId, patch: null, limit: 30 });
      const { overview, profiles: snapshots } = await profiles.read(ownerId, player.id, "RIOT", undefined, 1, queueId);
      expect(snapshots.every((p) => p.queueId === queueId)).toBe(true);
      expect(overview.games).toBeLessThanOrEqual(job.stored);
      console.info(JSON.stringify({ queueId, listed: job.total, stored: job.stored, analyzed: overview.games, missingTimelines: job.missingTimelines }));
    }
    await refreshRiotProfile(db, ownerId, player.id);
    const row = await db.player.findUniqueOrThrow({ where: { id: player.id } });
    expect(row.riotProfile).toHaveProperty("mastery");
    expect(row.soloRank).toHaveProperty("entry");
    expect(row.flexRank).toHaveProperty("entry");
  } finally {
    await db.$transaction([db.matchTimeline.deleteMany({ where: { match: { ownerId } } }), db.matchParticipant.deleteMany({ where: { ownerId } }),
      db.match.deleteMany({ where: { ownerId } }), db.syncJob.deleteMany({ where: { ownerId } }), db.player.deleteMany({ where: { ownerId } }),
      db.user.delete({ where: { id: ownerId } })]);
    await db.$disconnect();
  }
});
