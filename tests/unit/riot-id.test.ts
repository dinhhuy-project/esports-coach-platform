import {describe,it,expect} from "vitest";
import {playerCreateInput,memberCreateInput,riotIdInput} from "@/modules/teams/contracts";
describe("combined Riot ID creation",()=>{
 it("trims separators while preserving Unicode, internal spaces and case",()=>{
  expect(riotIdInput.parse("  Số 10 Cổ Điển # 4204  ")).toEqual({gameName:"Số 10 Cổ Điển",tagLine:"4204"});
  expect(playerCreateInput.parse({displayName:"Hưng",riotId:"Name#Tag",platform:"vn2"})).toEqual({displayName:"Hưng",gameName:"Name",tagLine:"Tag",platform:"VN2"});
 });
 it("rejects missing or multiple separators, empty parts, NUL and oversized segments",()=>{
  for(const riotId of ["", "Name","Name#","#Tag"," # ","Name#Tag#More","a\0#VN","a".repeat(65)+"#VN","Name#"+"a".repeat(33)]){
   expect(riotIdInput.safeParse(riotId).success,riotId).toBe(false);
  }
  expect(riotIdInput.safeParse("a".repeat(64)+"#"+"b".repeat(32)).success).toBe(true);
 });
 it("handles both creation paths, rejects mixed identities and snapshots, preserves legacy callers",()=>{
  const data={displayName:"A",riotId:"Name#VN",platform:"VN2"},roles={primaryRole:"TOP",eligibleRoles:["TOP"]};
  expect(memberCreateInput.parse({player:data,...roles})).toMatchObject({player:{gameName:"Name",tagLine:"VN"}});
  for(const extra of [{gameName:"Other"},{tagLine:"Other"},{riotProfile:{}},{soloRank:{}}]){
   expect(playerCreateInput.safeParse({...data,...extra}).success).toBe(false);
   expect(memberCreateInput.safeParse({player:{...data,...extra},...roles}).success).toBe(false);
  }
  expect(playerCreateInput.parse({displayName:"A",gameName:"Name",tagLine:"VN",platform:"VN2"})).toMatchObject({gameName:"Name",tagLine:"VN"});
 });
});
