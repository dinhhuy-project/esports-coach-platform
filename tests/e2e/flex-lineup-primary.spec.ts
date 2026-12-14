import "dotenv/config";
import {test,expect} from "@playwright/test";
import {PrismaPg} from "@prisma/adapter-pg";
import {PrismaClient} from "../../src/generated/prisma/client";
import {seedDemo} from "../../prisma/demo";
import {seedLineupDemo} from "../../prisma/lineup-demo";
import {seedFlexMatches} from "../fixtures/flex-db";
import {fixtureTournament} from "../fixtures/tournament-db";
import {removeLineupFixtures} from "../fixtures/lineup-db";
import {testDatabaseUrl} from "../database";
test.use({trace:"off"});
test("confirms the primary Flex lineup and preserves its evidence across reload; Solo stays secondary",async({page,playwright},info)=>{
 test.setTimeout(90000);
 const db=new PrismaClient({adapter:new PrismaPg({connectionString:testDatabaseUrl()})}),owners:string[]=[];
 const credentials=()=>({email:crypto.randomUUID()+"@example.test",password:crypto.randomUUID()});
 const a=credentials(),b=credentials(),headers={origin:"http://127.0.0.1:4173"};
 const other=await playwright.request.newContext({baseURL:headers.origin});
 try{
  const home=await seedDemo(db,a.email,a.password);owners.push(home.coachId);
  owners.push((await seedDemo(db,b.email,b.password)).coachId);
  const players=await seedLineupDemo(db,home.coachId,home.teamId);await seedFlexMatches(db,home.coachId);
  const input=await fixtureTournament(db,home.coachId,home.teamId);
  const anonymous=await other.post("/api/v1/preparations/"+crypto.randomUUID()+"/lineups/flex/confirm",{headers,data:{}});
  expect(anonymous.status()).toBe(401);
  for(const [client,data] of [[page.request,a],[other,b]] as const)expect((await client.post("/api/v1/auth/login",{headers,data})).status()).toBe(200);
  const create=async()=>{const response=await page.request.post("/api/v1/preparations",{headers,data:input});expect(response.status()).toBe(201);return (await response.json()).id as string;};
  const prep=await create(),url="/coach/teams/"+home.teamId+"/lineups?source=DEMO&prep="+prep;
  expect((await other.post("/api/v1/preparations/"+prep+"/lineups/flex/confirm",{headers,data:{}})).status()).toBe(404);
  await page.goto(url);
  const tabs=page.getByRole("navigation",{name:"Loại ma trận phối hợp",exact:true});
  await expect(tabs.getByRole("link",{name:"Ma trận Linh hoạt",exact:true})).toHaveAttribute("aria-current","page");
  const chooseFive=async()=>{
   for(const [name,role] of [["An","TOP"],["Bảo","JUNGLE"],["Chi","MID"],["Duy","ADC"],["Hà","SUPPORT"]]){
    await page.getByRole("button",{name:"Chọn cầu thủ · "+role,exact:true}).click();
    await page.getByRole("dialog",{name:"Chọn cầu thủ · "+role,exact:true}).getByRole("button",{name:"Chọn "+name+" · DEMO cho "+role,exact:true}).click();
   }
   await page.getByRole("button",{name:"Phân tích tổ hợp",exact:true}).click();
  };
  await chooseFive();
  await expect(page.getByRole("heading",{name:"Chốt đội hình theo Flex",exact:true})).toBeVisible();
  await expect(page.getByText("Minh · DEMO",{exact:true}).last()).toBeVisible();
  const confirmation=page.waitForResponse(r=>r.url().endsWith("/lineups/flex/confirm")&&r.request().method()==="POST");
  await page.getByRole("button",{name:"Xác nhận đội hình Flex",exact:true}).click();
  const result=await confirmation;expect(result.status()).toBe(200);
  expect((await result.json()).confirmation).toMatchObject({queue:440,basis:"FLEX",flexEvidence:{games:6}});
  await expect(page.getByRole("heading",{name:"Đội hình Flex đã xác nhận",exact:true})).toBeVisible();
  expect(await db.lineupMember.count({where:{option:{preparationId:prep}}})).toBe(6);
  await db.matchParticipant.updateMany({where:{ownerId:home.coachId,match:{queueId:440}},data:{stats:{kills:999}}});
  await db.teamRoster.updateMany({where:{teamId:home.teamId,playerId:players[0],activeTo:null},data:{eligibleRoles:["TOP"]}});
  await page.reload();
  await expect(page.getByRole("heading",{name:"Đội hình Flex đã xác nhận",exact:true})).toBeVisible();
  await expect(page.getByText("6 trận · Mẫu nhỏ",{exact:true})).toBeVisible();
  await page.screenshot({path:info.outputPath("flex-confirmed-desktop.png"),fullPage:true});
  await page.setViewportSize({width:390,height:844});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:info.outputPath("flex-confirmed-mobile.png"),fullPage:true});
  await tabs.getByRole("link",{name:"Ma trận Đơn/đôi",exact:true}).click();
  await expect(page.getByText("15 cặp cầu thủ",{exact:true})).toBeVisible();
  await expect(page.getByRole("button",{name:"Xác nhận đội hình này",exact:true})).toHaveCount(0);
  await page.goto(url);
  await page.getByRole("link",{name:"Tiếp tục chiến thuật bốn lớp →",exact:true}).click();
  await expect(page).toHaveURL(new RegExp("/preparations/"+prep+"/tactics"));
  // A new no-data decision requires coach acknowledgement and a reason, never silent Solo fallback.
  await db.teamRoster.updateMany({where:{teamId:home.teamId,playerId:players[0],activeTo:null},data:{eligibleRoles:["TOP","MID"]}});
  const emptyPrep=await create();
  await page.goto("/coach/teams/"+home.teamId+"/lineups?source=RIOT&prep="+emptyPrep);
  await chooseFive();
  const confirm=page.getByRole("button",{name:"Xác nhận đội hình Flex",exact:true});
  await expect(confirm).toBeDisabled();
  await page.getByLabel("Tôi xác nhận quyết định khi chưa có trận chung",{exact:true}).check();
  await page.getByLabel("Lý do quyết định",{exact:true}).fill("HLV chọn theo buổi tập và đủ các vai trò thi đấu.");
  await expect(confirm).toBeEnabled();await confirm.click();
  await expect(page.getByRole("heading",{name:"Đội hình Flex đã xác nhận",exact:true})).toBeVisible();
  const saved=await db.matchupPreparation.findUniqueOrThrow({where:{id:emptyPrep}});
  expect(saved.confirmation).toMatchObject({queue:440,flexEvidence:{games:0},coachNote:"HLV chọn theo buổi tập và đủ các vai trò thi đấu."});
 }finally{await other.dispose();try{await removeLineupFixtures(db,owners);}finally{await db.$disconnect();}}
});
