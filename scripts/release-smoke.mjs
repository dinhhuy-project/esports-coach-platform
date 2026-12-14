import { readFile, writeFile, mkdir } from "node:fs/promises";
import { parse } from "dotenv";

const origin = process.env.RELEASE_SMOKE_ORIGIN ?? "http://127.0.0.1:4180";
const target = new URL(origin);
if (target.protocol !== "http:" || target.hostname !== "127.0.0.1" || target.username || target.password || target.pathname !== "/" || target.search || target.hash)
  throw new Error("Release smoke accepts a loopback HTTP origin only.");
const env = parse(await readFile(".env.release"));
let cookie = "";
async function request(path, method = "GET", data) {
  const response = await fetch(origin+path, {method,headers:{
    origin, ...(cookie ? {cookie} : {}), ...(data ? {"content-type":"application/json"} : {}),
  },body:data ? JSON.stringify(data) : undefined,signal:AbortSignal.timeout(60000)});
  if (!response.ok) {
    const failure = await response.json().catch(() => ({}));
    throw new Error(method+" "+path.split("?")[0]+" returned "+response.status+" "+(failure.error?.code??"")+" "+(data?.command?.type??""));
  }
  if (path.endsWith("/auth/login")) cookie = response.headers.get("set-cookie").split(";")[0];
  return response.headers.get("content-type")?.includes("json") ? response.json() : response.text();
}
const turns = "BB BR BB BR BB BR PB PR PR PB PB PR BR BB BR BB PR PB PB PR".split(" ");
const roles = ["TOP","JUNGLE","MID","ADC","SUPPORT"];
async function completeDraft(preparationId, series) {
  const draft = await request("/api/v1/drafts","POST",{preparationId,ownSide:"BLUE",...(series?{series}: {})});
  const path = "/api/v1/drafts/"+draft.id;
  const view = await request(path);
  const locked = new Set((view.series?.locks??[]).map((l)=>l.championId));
  const ids = view.catalog.map((c)=>c.id).filter((id)=>!locked.has(id));
  if(ids.length<20) throw new Error("Not enough DEMO champions.");
  let revision=0;
  const picks=[];
  for(const [i,t] of turns.entries()) {
    const action={kind:t[0]==="B"?"BAN":"PICK",side:t[1]==="B"?"BLUE":"RED",championId:ids[i]};
    await request(path,"PATCH",{expectedRevision:revision++,command:{type:"PLAY",action}});
    if(action.kind==="PICK"&&action.side==="BLUE") picks.push(ids[i]);
  }
  for(const [i,role] of roles.entries())
    await request(path,"PATCH",{expectedRevision:revision++,command:{type:"ASSIGN",side:"BLUE",role,championId:picks[i]}});
  await request(path,"PATCH",{expectedRevision:revision,command:{type:"CONFIRM"}});
  const stored = await request(path);
  if(stored.actions.length!==20) throw new Error("Incomplete saved draft.");
  return draft.id;
}
try {
  await request("/api/v1/health");
  await request("/api/v1/auth/login","POST",{email:env.DEMO_EMAIL,password:env.DEMO_PASSWORD});
  const {coach}=await request("/api/v1/auth/session");
  const {teams}=await request("/api/v1/teams");
  const home=teams.find((t)=>t.kind==="HOME"&&t.ownerId===coach.id),enemy=teams.find((t)=>t.kind==="OPPONENT"&&t.ownerId===coach.id);
  if(!home||!enemy)throw new Error("Release DEMO teams missing.");
  const {tournaments}=await request("/api/v1/tournaments");
  async function tournamentFor(mode){
    for(const t of tournaments.filter((t)=>t.rules.draftMode===mode&&t.rules.bestOf===3&&t.rules.rankMode==="FREE")){
      const detail=await request("/api/v1/tournaments/"+t.id);
      if([home.id,enemy.id].every((id)=>detail.entries.some((e)=>e.teamId===id&&e.ruleVersion===detail.revision)))return t.id;
    }
    throw new Error("Run release:seed for registered DEMO tournaments.");
  }
  const standardTournament=await tournamentFor("STANDARD"),fearlessTournament=await tournamentFor("FEARLESS");
  const roster=await request("/api/v1/teams/"+home.id+"/roster");
  if(roster.activeCount<6||!roster.active.some((m)=>m.eligibleRoles.length>1)) throw new Error("Missing six-player Flex roster.");
  const prep=await request("/api/v1/preparations","POST",{teamId:home.id,opponentId:enemy.id,tournamentId:standardTournament});
  const base="/api/v1/preparations/"+prep.id;
  const scout=await request("/api/v1/opponents/"+enemy.id+"/scout","POST",{source:"DEMO",preparationId:prep.id});
  await request(base+"/scouting","POST",{reportId:scout.id});
  await request(base+"/lineups","POST",{source:"DEMO",expectedRevision:0});
  const generated=await request(base);
  await request("/api/v1/lineups/"+generated.options[0].id+"/confirm","POST",{expectedRevision:1});
  await request(base+"/generate","POST",{expectedRevision:0});
  const standard=await completeDraft(prep.id);
  let tactics=await request(base+"/tactics");
  await request(base+"/tactics","PATCH",{action:"FINALIZE",expectedRevision:tactics.plan.revision});
  tactics=await request(base+"/tactics");
  const standardFinal=tactics.plan.revision;
  const finalUrl="/coach/preparations/"+prep.id+"/final/"+standardFinal;
  if(!(await request(finalUrl)).includes("Bản chuẩn bị trước trận")) throw new Error("Saved sheet not readable.");
  const fearlessPrep=await request("/api/v1/preparations","POST",{teamId:home.id,opponentId:enemy.id,tournamentId:fearlessTournament});
  const fearlessBase="/api/v1/preparations/"+fearlessPrep.id;
  await request(fearlessBase+"/scouting","POST",{reportId:scout.id});
  await request(fearlessBase+"/lineups","POST",{source:"DEMO",expectedRevision:0});
  const fearlessOptions=await request(fearlessBase);
  await request("/api/v1/lineups/"+fearlessOptions.options[0].id+"/confirm","POST",{expectedRevision:1});
  await request(fearlessBase+"/generate","POST",{expectedRevision:0});
  const series=await request("/api/v1/series","POST",{preparationId:fearlessPrep.id,bestOf:3});
  const seriesView=await request("/api/v1/series/"+series.id);
  const ids=seriesView.catalog.map((c)=>c.id);
  await request("/api/v1/series/"+series.id+"/games/1/picks","PUT",{
    expectedRevision:0,operation:"REGISTER",confirmedActual:true,picks:{ownSide:"BLUE",blue:ids.slice(0,5),red:ids.slice(5,10)},
  });
  const fearless=await completeDraft(fearlessPrep.id,{id:series.id,gameNumber:2,expectedRevision:1});
  const again=await request(finalUrl);
  if(!again.includes("Bản chuẩn bị trước trận")) throw new Error("Earlier final sheet lost.");
  await mkdir("backups",{recursive:true});
  await writeFile("backups/release-smoke.json",JSON.stringify({source:"DEMO",origin,preparationId:prep.id,fearlessPreparationId:fearlessPrep.id,standard,fearless,finalUrl},null,2));
  console.info("Offline release workflow passed: six players/Flex, opponent, scouting, lineup, tactics, Standard, actual-history Fearless and saved final sheet.");
  await request("/api/v1/auth/logout","POST",{});
} catch(error) { console.error(error.message);process.exitCode=1; }
