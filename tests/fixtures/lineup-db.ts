import type { PrismaClient } from "../../src/generated/prisma/client";
// Only called with fresh fixture owner IDs on the dedicated test datasource.
export async function removeLineupFixtures(db: PrismaClient, owners: string[]) {
  const where = { ownerId: { in: owners } };
  await db.$transaction(async (tx) => {
    const ownedTournaments=await tx.tournament.findMany({where:{entries:{some:where}},select:{id:true}});
    await tx.$executeRaw`SET CONSTRAINTS "matchup_preparations_selected_id_id_owner_id_fkey" DEFERRED`;
    await tx.draftPlan.deleteMany({ where });
    await tx.matchSeries.deleteMany({where});
    await tx.tacticalRevision.deleteMany({ where });
    await tx.lineupOption.deleteMany({ where });
    await tx.matchupPreparation.deleteMany({ where });
    await tx.scoutingReport.deleteMany({ where });
    await tx.tournamentEntry.deleteMany({where});
    await tx.tournament.deleteMany({where:{id:{in:ownedTournaments.map((t)=>t.id)},entries:{none:{}},preparations:{none:{}}}});
    await tx.tournament.deleteMany({where:{name:{in:owners.map((id)=>"FIXTURE "+id)},entries:{none:{}}}});
    await tx.matchTimeline.deleteMany({ where: { match: where } });
    await tx.matchParticipant.deleteMany({ where });
    await tx.match.deleteMany({ where });
    await tx.teamRoster.deleteMany({ where });
    await tx.syncJob.deleteMany({ where });
    await tx.player.deleteMany({ where });
    await tx.team.deleteMany({ where });
    await tx.user.deleteMany({ where: { id: { in: owners } } });
  });
}
