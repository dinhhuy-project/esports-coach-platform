import {boundedMatchWindow} from "@/config/match-window";
import "server-only";
import { z } from "zod";
import type { RateGate } from "./rate";
import { summonerSchema, topMasteries, accountSchema, catalogVersion, idsSchema, matchSchema, ranksSchema, routing, soloQueue, type HistoryQueue, SyncFault, timelineSchema } from "./contracts";

const champions = z.object({ version: catalogVersion, data: z.record(z.string(), z.object({
  key: z.string().regex(/^[1-9]\d{0,5}$/), id: z.string().min(1), name: z.string().min(1),
})) });
const enc = encodeURIComponent;
export class RiotClient {
  constructor(private gate: RateGate, private key = process.env.RIOT_API_KEY, private fetcher: typeof fetch = fetch) {}

  private async read<T>(url: string, schema: z.ZodType<T>, method?: string): Promise<T> {
    const host = new URL(url).hostname;
    if (method) {
      if (!this.key) throw new SyncFault("RIOT_KEY_MISSING");
      await this.gate.before(host, method);
    }
    let response;
    try {
      response = await this.fetcher(url, { redirect: "error", cache: "no-store", signal: AbortSignal.timeout(10000),
        headers: method ? { "X-Riot-Token": this.key! } : {} });
    } catch { throw new SyncFault("NETWORK_TIMEOUT", 2000); }
    const seconds = Number(response.headers.get("Retry-After") ?? 1);
    const delay = Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds * 1000) : 1000;
    if (method) await this.gate.after(host, method, response.headers, response.status === 429 ? delay : undefined);
    if (!response.ok) {
      await response.body?.cancel();
      const retry = response.status === 429 ? delay : response.status >= 500 ? Math.max(2000, delay) : undefined;
      throw new SyncFault((method ? "RIOT_" : "CATALOG_") + response.status, retry);
    }
    let raw;
    try { raw = await response.json(); }
    catch (error) {
      if (error instanceof SyntaxError) throw new SyncFault("INVALID_UPSTREAM_JSON");
      throw new SyncFault("NETWORK_TIMEOUT", 2000);
    }
    const result = schema.safeParse(raw);
    if (!result.success) throw new SyncFault("INVALID_UPSTREAM_DATA");
    return result.data;
  }

  account(platform: string, gameName: string, tag: string) {
    return this.read("https://" + routing(platform).account + ".api.riotgames.com/riot/account/v1/accounts/by-riot-id/" +
      enc(gameName) + "/" + enc(tag), accountSchema, "account:identity");
  }
  rank(platform: string, puuid: string) {
    return this.read("https://" + routing(platform).league + ".api.riotgames.com/lol/league/v4/entries/by-puuid/" +
      enc(puuid), ranksSchema, "league:rank");
  }
  summoner(platform: string, puuid: string) {
    return this.read("https://" + routing(platform).league + ".api.riotgames.com/lol/summoner/v4/summoners/by-puuid/" +
      enc(puuid), summonerSchema, "summoner:profile");
  }
  mastery(platform: string, puuid: string) {
    return this.read("https://" + routing(platform).league + ".api.riotgames.com/lol/champion-mastery/v4/champion-masteries/by-puuid/" +
      enc(puuid) + "/top?count=3", topMasteries, "mastery:top");
  }
  private matches(platform: string) {
    return "https://" + routing(platform).match + ".api.riotgames.com/lol/match/v5/matches/";
  }
  ids(platform: string, puuid: string, count: number, queue: HistoryQueue = soloQueue) {
    return this.read(this.matches(platform) + "by-puuid/" + enc(puuid) + "/ids?queue=" + queue + "&start=0&count=" + boundedMatchWindow(count), idsSchema, "match:ids");
  }
  match(platform: string, id: string) {
    return this.read(this.matches(platform) + enc(id), matchSchema, "match:detail");
  }
  timeline(platform: string, id: string) {
    return this.read(this.matches(platform) + enc(id) + "/timeline", timelineSchema, "match:timeline");
  }
  async catalog() {
    const [version] = await this.read("https://ddragon.leagueoflegends.com/api/versions.json",
      z.tuple([catalogVersion]).rest(z.string()));
    const data = await this.read("https://ddragon.leagueoflegends.com/cdn/" + version + "/data/vi_VN/champion.json", champions);
    const rows = Object.values(data.data).map((c) => ({ id: Number(c.key), slug: c.id, name: c.name, version }));
    if (!rows.length || new Set(rows.map((c) => c.id)).size !== rows.length || data.version !== version) throw new SyncFault("INVALID_CATALOG");
    return rows;
  }
}
export type SyncSource = Pick<RiotClient, "account" | "rank" | "ids" | "match" | "timeline" | "catalog">;
