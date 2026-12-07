import "server-only";
import { z } from "zod";
import type { PrismaClient } from "@/generated/prisma/client";
import { SyncFault } from "./contracts";

const windowSchema = z.object({ seconds: z.number().positive(), limit: z.number().positive(),
  used: z.number().nonnegative(), until: z.number().nonnegative() });
const stateSchema = z.record(z.string(), z.object({ blocked: z.number(), windows: z.array(windowSchema) }));
type State = z.infer<typeof stateSchema>;
type Bucket = State[string];
function pairs(value: string | null) {
  const result = new Map<number, number>();
  for (const pair of (value ?? "").split(",")) {
    const [n, seconds] = pair.split(":").map(Number);
    if (Number.isSafeInteger(n) && n >= 0 && Number.isSafeInteger(seconds) && seconds > 0) result.set(seconds, n);
  }
  return result;
}
function bucket(state: State, key: string): Bucket {
  return state[key] ??= { blocked: 0, windows: [] };
}
export function reserve(state: State, method: string, now: number) {
  const app = bucket(state, "app");
  if (!app.windows.length) app.windows = [[20, 1], [100, 120]].map(([limit, seconds]) => ({ limit, seconds, used: 0, until: 0 }));
  const endpoint = bucket(state, method);
  if (!endpoint.windows.length) endpoint.windows.push({ seconds: 1, limit: 1, used: 0, until: 0 });
  const scopes = [app, endpoint, bucket(state, method.split(":")[0])];
  let wait = 0;
  for (const scope of scopes) {
    wait = Math.max(wait, scope.blocked - now);
    for (const w of scope.windows) {
      if (now >= w.until) { w.until = now + w.seconds * 1000; w.used = 0; }
      if (w.used >= w.limit) wait = Math.max(wait, w.until - now);
    }
  }
  if (wait > 0) throw new SyncFault("RATE_WAIT", wait);
  for (const scope of scopes) for (const w of scope.windows) w.used++;
}

export function observe(state: State, method: string, headers: Headers, now: number, backoff?: number) {
  for (const [header, key] of [["App", "app"], ["Method", method]]) {
    const limits = pairs(headers.get("X-" + header + "-Rate-Limit"));
    const counts = pairs(headers.get("X-" + header + "-Rate-Limit-Count"));
    const scope = bucket(state, key);
    if (limits.size) scope.windows = scope.windows.filter((w) => limits.has(w.seconds));
    for (const [seconds, limit] of limits) {
      if (limit === 0) continue;
      let w = scope.windows.find((window) => window.seconds === seconds);
      if (!w) { w = { seconds, limit, until: 0, used: 0 }; scope.windows.push(w); }
      if (w.until <= now) { w.until = now + seconds * 1000; w.used = 0; }
      w.limit = limit;
      w.used = Math.max(w.used, counts.get(seconds) ?? 1);
    }
  }
  if (backoff !== undefined) {
    const type = headers.get("X-Rate-Limit-Type")?.toLowerCase();
    const key = type === "method" ? method : type === "service" ? method.split(":")[0] : "app";
    const scope = bucket(state, key);
    scope.blocked = Math.max(scope.blocked, now + backoff);
  }
}

export interface RateGate {
  before(host: string, method: string): Promise<void>;
  after(host: string, method: string, headers: Headers, backoff?: number): Promise<void>;
}
export function databaseRateGate(db: PrismaClient): RateGate {
  async function change(host: string, fn: (s: State, now: number) => void) {
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"riot-rate:" + host}, 0))`;
      const row = await tx.riotRateState.findUnique({ where: { host } });
      const state = stateSchema.parse(row?.windows ?? {});
      fn(state, Date.now());
      await tx.riotRateState.upsert({ where: { host }, create: { host, windows: state }, update: { windows: state } });
    });
  }
  return { before: (host, method) => change(host, (s, now) => reserve(s, method, now)),
    after: (host, method, headers, delay) => change(host, (s, now) => observe(s, method, headers, now, delay)) };
}
