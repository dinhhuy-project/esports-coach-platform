import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { adviceVersion } from "@/config/draft-advice";
import { roles } from "@/config/player-analytics";
import { ApiError } from "@/lib/api";
import { confirmationSchema } from "@/engines/lineup/types";
import { finalSheetSchema } from "@/engines/draft/final-sheet";
import { otherSide, picked } from "@/engines/draft/standard";
import { findDraft } from "@/modules/drafts/stored";
import type { ConfirmedDraft } from "@/engines/tactics/types";

export async function finalSheet(tx: Prisma.TransactionClient, ownerId: string, draft: ConfirmedDraft) {
  const board = await findDraft(tx, ownerId, draft.draftId, draft.preparationId);
  const enemy = otherSide(board.ownSide);
  const actualEnemy = picked(board.actions, enemy);
  if (
    board.tacticalRevision === null ||
    board.revision !== draft.revision ||
    board.optionId !== draft.optionId ||
    board.series?.invalidated ||
    board.series?.missingGames.length ||
    roles.some(
      (role) =>
        board.assignments[board.ownSide][role] !== draft.own[role] ||
        board.assignments[enemy][role] !== draft.opponent[role],
    ) ||
    (draft.opponentPicks ?? Object.values(draft.opponent)).some((id) => !actualEnemy.includes(id))
  )
    throw new ApiError(409, "INVALID_FINAL", "Bằng chứng chiến thuật không khớp bản draft đã chốt.");
  const prep = await tx.matchupPreparation.findFirstOrThrow({
    where: { id: draft.preparationId, ownerId, selectedId: draft.optionId },
    select: { confirmation: true, home: { select: { name: true } }, opponent: { select: { name: true } } },
  });
  const lineup = confirmationSchema.parse(prep.confirmation);
  const bench = lineup.members.find((m) => m.id === lineup.option.bench);
  if (!bench || lineup.preparationId !== draft.preparationId || lineup.optionId !== draft.optionId)
    throw new ApiError(409, "INVALID_FINAL", "Đội hình đã lưu không khớp hồ sơ.");
  const catalog = new Map(board.catalog.map((c) => [c.id, c]));
  const s = board.series;
  return finalSheetSchema.parse({
    version: "preparation-1.0.0",
    adviceVersion,
    draftId: board.id,
    draftRevision: board.revision,
    ruleset: board.ruleset,
    ownSide: board.ownSide,
    assignments: board.assignments,
    bench: { id: bench.id, name: bench.name },
    team: prep.home.name,
    opponent: prep.opponent?.name ?? null,
    turns: board.actions.map((a) => ({
      ...a,
      name: catalog.get(a.championId)!.name,
      catalogVersion: catalog.get(a.championId)!.catalogVersion,
    })),
    series: s && {
      id: s.id,
      bestOf: s.bestOf,
      game: s.gameNumber,
      historyRevision: s.historyRevision,
      locks: s.locks.map((l) => ({ ...l, name: catalog.get(l.championId)!.name })),
    },
  });
}
