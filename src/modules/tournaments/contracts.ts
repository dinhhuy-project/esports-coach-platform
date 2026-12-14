import { z } from "zod";
import { roleInput } from "@/modules/teams/contracts";
import { storedRank } from "@/integrations/riot/contracts";

export const tiers = ["IRON", "BRONZE", "SILVER", "GOLD", "PLATINUM", "EMERALD", "DIAMOND", "MASTER", "GRANDMASTER", "CHALLENGER"] as const;
export const rankBound = z.strictObject({ tier: z.enum(tiers), division: z.enum(["IV", "III", "II", "I"]) });
export function rankValue(rank: z.infer<typeof rankBound>) {
  const tier = tiers.indexOf(rank.tier);
  return tier * 4 + (tier >= 7 ? 0 : ["IV", "III", "II", "I"].indexOf(rank.division));
}
export const tournamentRules = z.strictObject({
  bestOf: z.union([z.literal(1), z.literal(3), z.literal(5)]),
  draftMode: z.enum(["STANDARD", "FEARLESS"]),
  rankMode: z.enum(["FREE", "BOUNDED"]),
  queueId: z.union([z.literal(420), z.literal(440)]),
  minRank: rankBound,
  maxRank: rankBound,
}).refine((r) => r.rankMode === "FREE" || rankValue(r.minRank) <= rankValue(r.maxRank), { message: "Rank tối thiểu phải không lớn hơn rank tối đa." });
export type TournamentRules = z.infer<typeof tournamentRules>;
export const tournamentInput = z.strictObject({ name: z.string().trim().min(1).max(120), rules: tournamentRules });
export const tournamentPatch = tournamentInput.extend({ expectedRevision: z.number().int().nonnegative() });
export const registrationInput = z.strictObject({ teamId: z.uuid(), playerIds: z.array(z.uuid()).length(6), expectedRevision: z.number().int().min(-1) })
  .refine((r) => new Set(r.playerIds).size === 6, { message: "Chọn đúng sáu cầu thủ khác nhau." });
export const registeredPlayer = roleInput.safeExtend({
  playerId: z.uuid(), membershipId: z.uuid(), name: z.string(), rank: storedRank.nullable(),
});
export const registeredRoster = z.array(registeredPlayer).length(6).refine((r) => new Set(r.map((p) => p.playerId)).size === 6);
const entrySnapshot = z.object({ id: z.uuid(), revision: z.number().int().nonnegative(), roster: registeredRoster });
export const tournamentContext = z.strictObject({
  tournamentId: z.uuid(), name: z.string(), ruleVersion: z.number().int().nonnegative(), rules: tournamentRules,
  home: entrySnapshot, away: entrySnapshot,
});

// Eligibility is evidence at registration, never a live win prediction.
export function rankEligibility(rules: TournamentRules, value: unknown, platform: string, now: Date): string | null {
  if (rules.rankMode === "FREE") return null;
  const parsed = storedRank.safeParse(value);
  if (!parsed.success || !parsed.data.entry) return "Chưa có rank đã xác minh cho hàng chờ của giải.";
  const { entry, fetchedAt } = parsed.data;
  const age = now.getTime() - Date.parse(fetchedAt);
  if (age < -300000 || age > 86400000) return "Rank đã quá 24 giờ; cập nhật Riot trước khi đăng ký.";
  if (parsed.data.platform !== platform || entry.queueType !== (rules.queueId === 420 ? "RANKED_SOLO_5x5" : "RANKED_FLEX_SR")) return "Rank không khớp máy chủ hoặc hàng chờ của giải.";
  const rank = rankBound.safeParse({ tier: entry.tier, division: entry.rank });
  if (!rank.success) return "Rank không được hỗ trợ.";
  const score = rankValue(rank.data);
  return score < rankValue(rules.minRank) || score > rankValue(rules.maxRank) ? "Rank nằm ngoài khoảng cho phép của giải." : null;
}
