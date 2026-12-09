import type { Role } from "./player-analytics";

export const adviceVersion = "draft-advice-1.0.0";
export const tagVersion = "champion-tags-16.24-v1";
export const tagPatch = "16.24";
export const capabilities = ["engage", "frontline", "peel", "waveclear", "mobility"] as const;
export type Capability = (typeof capabilities)[number];
export const capabilityLabels: Record<Capability, string> = {
  engage: "Mở giao tranh",
  frontline: "Tuyến trước",
  peel: "Bảo kê",
  waveclear: "Dọn lính",
  mobility: "Cơ động",
};
export const phases = ["Đầu", "Giữa", "Cuối"] as const;
export const damageTypes = ["Vật lý", "Phép", "Hỗn hợp"] as const;
type Tag = {
  roles: Role[];
  traits: Capability[];
  damage: (typeof damageTypes)[number];
  phase: (typeof phases)[number];
};
function tag(roles: Role[], traits: Capability[], damage: Tag["damage"], phase: Tag["phase"]): Tag {
  return { roles, traits, damage, phase };
}
// Editorial patch-specific kit descriptions. No matchup or win-rate data is encoded here.
const tags: Record<number, Tag> = {
  86: tag(["TOP"], ["frontline", "waveclear"], "Vật lý", "Giữa"),
  19: tag(["JUNGLE", "TOP"], ["engage", "frontline", "mobility"], "Hỗn hợp", "Đầu"),
  1: tag(["MID", "SUPPORT"], ["engage", "peel", "waveclear"], "Phép", "Giữa"),
  22: tag(["ADC", "SUPPORT"], ["engage", "peel"], "Vật lý", "Giữa"),
  89: tag(["SUPPORT"], ["engage", "frontline", "peel"], "Phép", "Đầu"),
  24: tag(["TOP", "JUNGLE"], ["mobility", "frontline"], "Hỗn hợp", "Cuối"),
  254: tag(["JUNGLE"], ["engage", "frontline", "mobility"], "Vật lý", "Giữa"),
  103: tag(["MID"], ["engage", "mobility", "waveclear"], "Phép", "Giữa"),
  51: tag(["ADC"], ["waveclear"], "Vật lý", "Đầu"),
  40: tag(["SUPPORT"], ["peel", "mobility"], "Phép", "Giữa"),
  3: tag(["MID", "SUPPORT"], ["engage", "frontline", "peel", "waveclear"], "Phép", "Giữa"),
  10: tag(["TOP", "MID"], ["peel", "waveclear"], "Hỗn hợp", "Cuối"),
};
export type CatalogEntry = { id: number; name: string; catalogVersion: string };
export function championTag(champion: CatalogEntry | undefined) {
  if (
    !champion ||
    (champion.catalogVersion !== "DEMO" &&
      champion.catalogVersion.split(".").slice(0, 2).join(".") !== tagPatch)
  )
    return null;
  return tags[champion.id] ?? null;
}
export const weights = {
  pick: { mastery: 35, fit: 25, need: 20, matchup: 10, flex: 10 },
  ban: { threat: 40, mastery: 25, matchup: 20, fit: 15 },
  maxBanCost: 20,
} as const;
