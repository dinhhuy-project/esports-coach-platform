import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { expect, it, vi } from "vitest";
import { PrismaClient } from "@/generated/prisma/client";
import { SyncService, type JobView } from "@/modules/sync/service";
import { checkpointSchema } from "@/modules/sync/checkpoint";
import { storedRank } from "@/integrations/riot/contracts";
import { testDatabaseUrl } from "../database";

vi.mock("server-only", () => ({}));

// Only the explicit live config includes this file. Public VN Solo/Duo ladder handles.
const accounts = [["Woshiri", "201"], ["Lâm Triều Anh", "1607"], ["cẩm tú 2023", "1104"]];
it("imports recent VN ranked matches and repeats sync in a disposable workspace", async () => {
  if (!process.env.RIOT_API_KEY) throw new Error("RIOT_API_KEY is required for the live smoke.");
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
  const service = new SyncService(db);
  const user = await db.user.create({ data: { email: crypto.randomUUID() + "@example.test", passwordHash: "disabled", isDemo: true } });
  const ownerId = user.id;
  async function finish(job: JobView) {
    for (let i = 0; i < 12; i++) {
      if (job.status === "COMPLETED" || job.status === "PARTIAL") return job;
      if (job.status === "FAILED") throw new Error("Live job failed: " + job.errorCode);
      const wait = job.retryAt ? Math.max(0, Date.parse(job.retryAt) - Date.now() + 20) : 0;
      if (wait > 60000) throw new Error("Live job paused: " + job.errorCode);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      job = await service.run(ownerId, job.id);
    }
    throw new Error("Live smoke batch limit reached.");
  }
  try {
    let version: string | null = null;
    for (const [gameName, tagLine] of accounts) {
      const p = await db.player.create({ data: { ownerId, displayName: gameName, gameName, tagLine, platform: "VN2" } });
      const first = await finish(await service.create(ownerId, p.id, 2));
      const second = await finish(await service.create(ownerId, p.id, 2));
      version = second.catalogVersion;
      expect(first.stored).toBeGreaterThan(0);
      expect(second.stored).toBeGreaterThan(0);
      const jobs = await db.syncJob.findMany({ where: { ownerId, id: { in: [first.id, second.id] } } });
      const requestedIds = new Set(jobs.flatMap((job) => checkpointSchema.parse(job.checkpoint).ids ?? []));
      const matches = await db.match.findMany({ where: { ownerId, externalMatchId: { in: [...requestedIds] }, participants: { some: { playerId: p.id } } },
        select: { externalMatchId: true, queueId: true, patch: true, timeline: { select: { status: true } }, _count: { select: { participants: true } } } });
      expect(matches.every((m) => m.queueId === 420 && m._count.participants === 10)).toBe(true);
      expect(matches).toHaveLength(requestedIds.size);
      const profile = await db.player.findUniqueOrThrow({ where: { id: p.id } });
      const rank = storedRank.parse(profile.soloRank).entry;
      console.info(JSON.stringify({ riotId: gameName + "#" + tagLine, first: first.status, second: second.status,
        firstStored: first.stored, secondStored: second.stored, catalogVersion: second.catalogVersion, rank: rank?.tier, matches }));
    }
    const total = await db.match.count({ where: { ownerId } });
    console.info("Live workspace matches:", total, "participants:", await db.matchParticipant.count({ where: { ownerId } }),
      "catalog:", await db.champion.count({ where: { catalogVersion: version! } }));
  } finally {
    await db.$transaction([db.matchTimeline.deleteMany({ where: { match: { ownerId } } }), db.matchParticipant.deleteMany({ where: { ownerId } }),
      db.match.deleteMany({ where: { ownerId } }), db.syncJob.deleteMany({ where: { ownerId } }), db.player.deleteMany({ where: { ownerId } }),
      db.user.delete({ where: { id: ownerId } })]);
    await db.$disconnect();
  }
});
