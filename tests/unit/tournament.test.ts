import { describe, expect, it } from "vitest";
import { rankEligibility, rankValue, registrationInput, tournamentRules, type TournamentRules } from "@/modules/tournaments/contracts";
const now = new Date("2026-12-13T10:00:00Z");
const rules: TournamentRules = { bestOf: 3, draftMode: "STANDARD", rankMode: "BOUNDED", queueId: 420, minRank: { tier: "GOLD", division: "IV" }, maxRank: { tier: "DIAMOND", division: "II" } };
const snapshot = (tier="GOLD",rank="IV",queueType="RANKED_SOLO_5x5") => ({ platform:"VN2",fetchedAt:now.toISOString(),entry:{tier,rank,queueType,leaguePoints:20,wins:10,losses:5} });
describe("tournament rank evidence",()=>{
  it("includes rank boundaries, orders divisions and rejects outside ranks",()=>{
    expect(rankEligibility(rules,snapshot(),"VN2",now)).toBeNull();
    expect(rankEligibility(rules,snapshot("DIAMOND","II"),"VN2",now)).toBeNull();
    expect(rankEligibility(rules,snapshot("DIAMOND","I"),"VN2",now)).toContain("ngoài");
    expect(rankEligibility(rules,snapshot("SILVER","I"),"VN2",now)).toContain("ngoài");
    expect(rankValue({tier:"MASTER",division:"I"})).toBeGreaterThan(rankValue({tier:"DIAMOND",division:"I"}));
  });
  it("missing, unranked, stale and future evidence cannot qualify bounded ranks",()=>{
    for(const value of [null,{}, {...snapshot(),entry:null},{...snapshot(),fetchedAt:"2026-12-11T10:00:00Z"},{...snapshot(),fetchedAt:"2026-12-14T10:00:00Z"}]) expect(rankEligibility(rules,value,"VN2",now)).not.toBeNull();
  });
  it("uses the configured queue and platform",()=>{
    expect(rankEligibility(rules,snapshot("GOLD","IV","RANKED_FLEX_SR"),"VN2",now)).not.toBeNull();
    expect(rankEligibility({...rules,queueId:440},snapshot("GOLD","IV","RANKED_FLEX_SR"),"VN2",now)).toBeNull();
    expect(rankEligibility(rules,snapshot(),"KR",now)).not.toBeNull();
  });
  it("FREE skips missing ranks; invalid rank ranges and BO remain rejected",()=>{
    expect(rankEligibility({...rules,rankMode:"FREE"},null,"VN2",now)).toBeNull();
    expect(tournamentRules.safeParse({...rules,bestOf:2}).success).toBe(false);
    expect(tournamentRules.safeParse({...rules,minRank:rules.maxRank,maxRank:rules.minRank}).success).toBe(false);
  });
  it("requires exactly six unique players",()=>{
    const ids=Array.from({length:6},()=>crypto.randomUUID());
    const input={teamId:crypto.randomUUID(),playerIds:ids,expectedRevision:-1};
    expect(registrationInput.safeParse(input).success).toBe(true);
    expect(registrationInput.safeParse({...input,playerIds:ids.slice(1)}).success).toBe(false);
    expect(registrationInput.safeParse({...input,playerIds:[...ids,crypto.randomUUID()]}).success).toBe(false);
    expect(registrationInput.safeParse({...input,playerIds:[...ids.slice(1),ids[1]]}).success).toBe(false);
  });
});
