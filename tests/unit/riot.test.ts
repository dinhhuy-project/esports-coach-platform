import { expect, it, vi } from "vitest";
import { RiotClient } from "@/integrations/riot/client";
import { canonicalRole, normalizeMatch, normalizeTimeline, routing, summonerSchema, riotProfileSchema } from "@/integrations/riot/contracts";
import { observe, reserve } from "@/integrations/riot/rate";
import { fixtureIds, sampleMatch, sampleTimeline } from "../fixtures/riot";

vi.mock("server-only", () => ({}));
const gate = () => ({ before: vi.fn(async () => {}), after: vi.fn(async () => {}) });

it("routes known VN accounts, ranks and matches independently; encodes Riot IDs", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ puuid: "ok" }))
    .mockResolvedValueOnce(Response.json([])).mockResolvedValueOnce(Response.json([]));
  const client = new RiotClient(gate(), "fixture-key", fetcher);
  await client.account("VN2", "Tú An", "VN2"); await client.rank("VN2", "ok"); await client.ids("VN2", "ok", 20);
  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
    "https://asia.api.riotgames.com/riot/account/v1/accounts/by-riot-id/T%C3%BA%20An/VN2",
    "https://vn2.api.riotgames.com/lol/league/v4/entries/by-puuid/ok",
    "https://sea.api.riotgames.com/lol/match/v5/matches/by-puuid/ok/ids?queue=420&start=0&count=20",
  ]);
  fetcher.mockResolvedValueOnce(Response.json([]));
  await client.ids("VN2","ok",20,440);
  expect(fetcher.mock.calls.at(-1)?.[0]).toBe("https://sea.api.riotgames.com/lol/match/v5/matches/by-puuid/ok/ids?queue=440&start=0&count=20");
  fetcher.mockResolvedValueOnce(Response.json([]));
  await client.ids("VN2","ok",100);
  expect(fetcher.mock.calls.at(-1)?.[0]).toContain("&count=20");
  expect(() => routing("UNKNOWN")).toThrow("UNSUPPORTED_PLATFORM");
});

it.each([401, 403, 404, 429, 503])("sanitizes upstream HTTP %i and honors its retry policy", async (status) => {
  const g = gate();
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("private upstream", { status, headers: { "Retry-After": "7" } }));
  const client = new RiotClient(g, "fixture-key", fetcher);
  await expect(client.rank("VN2", "test")).rejects.toMatchObject({ code: "RIOT_" + status,
    retryMs: status === 429 || status === 503 ? 7000 : undefined });
  expect(fetcher).toHaveBeenCalledTimes(1);
  if (status === 429) expect(g.after.mock.calls[0]).toContain(7000);
});

it("treats timeout as retryable and invalid successful JSON as a data error", async () => {
  const fetcher = vi.fn<typeof fetch>().mockRejectedValueOnce(new DOMException("fixture", "TimeoutError"))
    .mockResolvedValueOnce(Response.json({ unrelated: "field" }));
  const client = new RiotClient(gate(), "fixture-key", fetcher);
  await expect(client.account("VN2", "x", "y")).rejects.toMatchObject({ code: "NETWORK_TIMEOUT", retryMs: 2000 });
  await expect(client.account("VN2", "x", "y")).rejects.toMatchObject({ code: "INVALID_UPSTREAM_DATA" });
});

it("loads a versioned Data Dragon catalog without sending the Riot token", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json(["16.23.1", "lolpatch_3.7"]))
    .mockResolvedValueOnce(Response.json({ version: "16.23.1", data: { Annie: { key: "1", id: "Annie", name: "Annie" } } }));
  const client = new RiotClient(gate(), "fixture-key", fetcher);
  expect(await client.catalog()).toEqual([{ id: 1, slug: "Annie", name: "Annie", version: "16.23.1" }]);
  for (const [, init] of fetcher.mock.calls) expect(init?.headers).toEqual({});
});

it("shares app windows and enforces method and service cooldowns", () => {
  const state = {};
  reserve(state, "match:detail", 0);
  observe(state, "match:detail", new Headers({ "X-App-Rate-Limit": "3:10", "X-App-Rate-Limit-Count": "2:10",
    "X-Method-Rate-Limit": "1:5", "X-Method-Rate-Limit-Count": "1:5" }), 0);
  expect(() => reserve(state, "match:detail", 1)).toThrow("RATE_WAIT");
  reserve(state, "match:ids", 1);
  expect(() => reserve(state, "other:read", 1)).toThrow("RATE_WAIT");
  reserve(state, "match:detail", 10001);
  observe(state, "match:detail", new Headers({ "X-Rate-Limit-Type": "service" }), 10001, 5000);
  expect(() => reserve(state, "match:ids", 10002)).toThrow("RATE_WAIT");
  reserve(state, "other:read", 10002);
});

it("keeps all ten slots, missing metrics and unknown positions; filters short and off-queue matches", () => {
  const id = fixtureIds[0], raw = sampleMatch(id);
  const match = normalizeMatch(raw, id, "fixture-puuid-0")!;
  expect(match.patch).toBe("16.23");
  expect(match.participants).toHaveLength(10);
  expect(match.participants[5]).toMatchObject({ role: null, stats: { kills: 0, visionScore: null } });
  expect(["TOP", "JUNGLE", "MIDDLE", "BOTTOM", "UTILITY", ""].map(canonicalRole)).toEqual(["TOP", "JUNGLE", "MID", "ADC", "SUPPORT", null]);
  expect(normalizeTimeline(sampleTimeline(id), match).frames).toHaveLength(1);
  expect(() => normalizeTimeline(sampleTimeline(fixtureIds[1]), match)).toThrow("INVALID_TIMELINE");
  expect(() => normalizeMatch(raw, id, "unknown")).toThrow("INVALID_PARTICIPANTS");
  raw.info.queueId = 440;
  expect(normalizeMatch(raw, id, "fixture-puuid-0")).toBeNull();
  raw.info.queueId = 420; raw.info.gameDuration = 200;
  expect(normalizeMatch(raw, id, "fixture-puuid-0")).toBeNull();
  raw.info.gameVersion = "11.19.0"; raw.info.gameDuration = 1800000;
  expect(normalizeMatch(raw, id, "fixture-puuid-0")?.durationSeconds).toBe(1800);
  raw.info.endOfGameResult = "Abort_Unexpected";
  expect(normalizeMatch(raw, id, "fixture-puuid-0")).toBeNull();
});

it("preserves real profile icon IDs, accepts old snapshots and rejects invalid icon IDs", () => {
  expect(summonerSchema.parse({ summonerLevel: 734, profileIconId: 0 })).toEqual({ summonerLevel: 734, profileIconId: 0 });
  const old = { fetchedAt: "2026-12-12T00:00:00Z", summonerLevel: 734, mastery: null };
  expect(riotProfileSchema.parse(old).profileIconId).toBeUndefined();
  expect(riotProfileSchema.parse({ ...old, profileIconId: null }).profileIconId).toBeNull();
  expect(summonerSchema.safeParse({ summonerLevel: 734, profileIconId: -1 }).success).toBe(false);
  expect(summonerSchema.safeParse({ summonerLevel: 734, profileIconId: 1.5 }).success).toBe(false);
});
