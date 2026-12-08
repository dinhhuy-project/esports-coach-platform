import { confidenceRules, halfLifeDays, minimumCoverage } from "@/config/player-analytics";
import type { Value } from "./types";

export function recencyWeight(playedAt: string, asOf: number) {
  return 2 ** (-(asOf - Date.parse(playedAt)) / 86400000 / halfLifeDays);
}
export function sampleConfidence(n: number, coverage = 1, meanRecency = 1) {
  let level = confidenceRules.thresholds.filter((threshold) => n >= threshold).length;
  if (coverage < confidenceRules.coverage || meanRecency < confidenceRules.meanRecency) level = Math.max(0, level - 1);
  return (["INSUFFICIENT", "LOW", "MEDIUM", "HIGH"] as const)[level];
}

export const round = (value: number) => Math.round(value * 10000) / 10000;
export function normalize(raw: Value, [lo, hi]: [number, number], invert = false): Value {
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) throw new RangeError("Invalid reference bounds");
  if (raw === null || !Number.isFinite(raw)) return null;
  const fraction = Math.max(0, Math.min(1, (raw - lo) / (hi - lo)));
  return 100 * (invert ? 1 - fraction : fraction);
}
export function ratio(a: Value, b: Value): Value {
  return a !== null && b !== null && b > 0 ? a / b : null;
}
export function sum(values: Value[]): Value {
  return values.length && values.every((v) => v !== null)
    ? values.reduce<number>((a, v) => a + (v ?? 0), 0)
    : null;
}
export type Weighted = { value: Value; weight: number };
export function average(parts: Weighted[]): Value {
  let total = 0,
    weight = 0;
  for (const part of parts)
    if (part.value !== null) {
      total += part.weight * part.value;
      weight += part.weight;
    }
  return ratio(total, weight);
}
export function composite(parts: Weighted[]) {
  const total = parts.reduce((v, p) => v + p.weight, 0);
  const available = parts.reduce((v, p) => v + (p.value === null ? 0 : p.weight), 0);
  const coverage = total ? available / total : 0;
  return { coverage, score: coverage + 1e-10 >= minimumCoverage ? average(parts) : null };
}
export function consistency(scores: number[]) {
  if (scores.length < 5) return null;
  const mean = scores.reduce((a, v) => a + v, 0) / scores.length;
  const variance = scores.reduce((a, v) => a + (v - mean) ** 2, 0) / scores.length;
  return round(100 * Math.max(0, 1 - Math.sqrt(variance) / 50));
}
export function effectiveSample(weights: number[]) {
  const total = weights.reduce((a, b) => a + b, 0);
  return round(
    ratio(
      total ** 2,
      weights.reduce((a, b) => a + b * b, 0),
    ) ?? 0,
  );
}
export function byKey<K extends string, V>(keys: readonly K[], get: (key: K) => V): Record<K, V> {
  return Object.fromEntries(keys.map((key) => [key, get(key)])) as Record<K, V>;
}
