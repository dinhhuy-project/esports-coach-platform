import {expect,it,vi} from "vitest";
import type {PrismaClient} from "@/generated/prisma/client";
vi.mock("server-only",()=>({}));
import {FlexSynergyService} from "@/modules/lineups/flex";

it("rejects an existing legacy preparation or a missing nested resource without inventing registration data",async()=>{
 for(const [record,code,status] of [[{tournamentContext:null},"LEGACY_PREPARATION",409],[null,"NOT_FOUND",404]] as const){
  const tx={team:{findFirst:vi.fn().mockResolvedValue({id:"team",kind:"HOME"})},
   matchupPreparation:{findFirst:vi.fn().mockResolvedValue(record)}};
  const db={$transaction:async(run:(transaction:typeof tx)=>Promise<unknown>)=>run(tx)} as unknown as PrismaClient;
  await expect(new FlexSynergyService(db).read("owner","team",{source:"RIOT",patch:null},"prep")).rejects.toMatchObject({code,status});
  expect(tx.matchupPreparation.findFirst).toHaveBeenCalledWith({where:{id:"prep",ownerId:"owner",teamId:"team"},select:{tournamentContext:true}});
 }
});
