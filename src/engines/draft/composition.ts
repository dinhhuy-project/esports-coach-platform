import { z } from "zod";
import {
  capabilities,
  championTag,
  damageTypes,
  phases,
  tagVersion,
  type CatalogEntry,
} from "@/config/draft-advice";
import { roles, type Role } from "@/config/player-analytics";

const count = z.number().int().nonnegative();
export const compositionSchema = z.object({
  picked: count,
  assigned: z.array(z.enum(roles)),
  known: count,
  unknown: z.array(z.number().int().positive()),
  traits: z.record(z.enum(capabilities), count.nullable()),
  damage: z.record(z.enum(damageTypes), count.nullable()),
  phases: z.record(z.enum(phases), count.nullable()),
});
export type Composition = z.infer<typeof compositionSchema>;
export const analysisSchema = z.object({
  tags: z.string(),
  own: compositionSchema,
  enemy: compositionSchema,
  notes: z.array(
    z.object({ id: z.enum(["R08", "R09", "R10", "R12"]), text: z.string(), role: z.enum(roles) }),
  ),
});
export function composition(
  ids: number[],
  assigned: Partial<Record<Role, number>>,
  catalog: CatalogEntry[],
): Composition {
  const byId = new Map(catalog.map((c) => [c.id, c]));
  const tagged = ids.map((id) => ({ id, tag: championTag(byId.get(id)) }));
  const known = tagged.flatMap((c) => (c.tag ? [c.tag] : []));
  const countBy = <K extends string>(
    keys: readonly K[],
    predicate: (t: (typeof known)[number], key: K) => boolean,
  ) =>
    Object.fromEntries(
      keys.map((k) => [k, known.length ? known.filter((t) => predicate(t, k)).length : null]),
    ) as Record<K, number | null>;
  return {
    picked: ids.length,
    assigned: roles.filter((r) => assigned[r] !== undefined),
    known: known.length,
    unknown: tagged.filter((c) => !c.tag).map((c) => c.id),
    traits: countBy(capabilities, (t, k) => t.traits.includes(k)),
    damage: countBy(damageTypes, (t, k) => t.damage === k),
    phases: countBy(phases, (t, k) => t.phase === k),
  };
}
export function analyzeComposition(own: Composition, enemy: Composition): z.infer<typeof analysisSchema> {
  const notes: z.infer<typeof analysisSchema>["notes"] = [];
  if (own.known === 5 && own.traits.frontline === 0)
    notes.push({
      id: "R08",
      role: "JUNGLE",
      text: "Thiếu tuyến trước theo nhãn của cả năm tướng. Kiểm tra tầm nhìn trước khi vào sông.",
    });
  if (own.known === 5 && (own.damage["Vật lý"] === 5 || own.damage["Phép"] === 5))
    notes.push({
      id: "R09",
      role: "MID",
      text: "Năm tướng cùng thiên hướng sát thương. Cân nhắc tài nguyên và cách đánh mục tiêu dài hơi.",
    });
  if ((enemy.traits.engage ?? 0) >= 2 && (enemy.traits.mobility ?? 0) >= 1)
    notes.push({
      id: "R10",
      role: "SUPPORT",
      text: "Đối thủ có nhiều công cụ mở giao tranh và cơ động. Giữ kỹ năng bảo vệ chủ lực khi bị áp sát.",
    });
  return { tags: tagVersion, own, enemy, notes };
}
