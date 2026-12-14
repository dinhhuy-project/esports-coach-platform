import "dotenv/config";
import {test,expect} from "@playwright/test";
import {PrismaPg} from "@prisma/adapter-pg";
import {PrismaClient} from "../../src/generated/prisma/client";
import {seedDemo} from "../../prisma/demo";
import {testDatabaseUrl} from "../database";
test.use({trace:"off"});
test("keeps loading across pauses and transport loss, resumes checkpoint and cancels on queue navigation",async({page},info)=>{
 const db=new PrismaClient({adapter:new PrismaPg({connectionString:testDatabaseUrl()})});
 let ownerId="";
 try{
  const login={email:crypto.randomUUID()+"@example.test",password:crypto.randomUUID()};
  const home=await seedDemo(db,login.email,login.password);ownerId=home.coachId;
  const player=await db.player.create({data:{ownerId,displayName:"Resume fixture",gameName:"Resume",tagLine:"VN",platform:"VN2"}});
  expect((await page.request.post("/api/v1/auth/login",{headers:{origin:"http://127.0.0.1:4173"},data:login})).status()).toBe(200);
  const now=Date.now();
  await page.clock.install({time:now});
  await page.goto("/coach/players/"+player.id);
  await page.clock.pauseAt(now+1000);
  const base={id:crypto.randomUUID(),playerId:player.id,requestedCount:20,queueId:420,total:20,processed:2,stored:2,skipped:0,
   missingDetails:0,missingTimelines:0,attempts:0,retryAt:null,leaseUntil:null,errorCode:null,updatedAt:new Date(now).toISOString(),catalogVersion:"1.2.3"};
  let runs=0,creates=0,reads=0,profiles=0,mode="pause";
  await page.route("**/api/v1/players/"+player.id+"/profiles",async route=>{profiles++;await route.fulfill({json:{profiles:[]}});});
  await page.route("**/api/v1/sync/jobs**",async route=>{
   const req=route.request();
   if(req.url().endsWith("/jobs")){creates++;await route.fulfill({json:{job:{...base,status:"PENDING"}}});return;}
   if(req.method()==="GET"){reads++;await route.fulfill({json:{job:{...base,status:mode==="network"?"PENDING":"PAUSED",retryAt:new Date(now+30000).toISOString()}}});return;}
   runs++;
   if(mode==="http"&&runs===1){await route.fulfill({status:429,headers:{"Retry-After":"30"},body:"Rate limited"});return;}
   if(mode==="network"&&runs===1){await route.abort("failed");return;}
   await route.fulfill({json:{job:{...base,status:runs===1?"PAUSED":"COMPLETED",retryAt:runs===1?new Date(now+30000).toISOString():null,
    processed:runs===1?2:20,stored:runs===1?2:20,errorCode:runs===1?"RIOT_429":null}}});
  });
  const panel=page.locator("section").filter({has:page.getByRole("heading",{name:"Đồng bộ Riot",exact:true})});
  await panel.getByRole("button",{name:"Đồng bộ lịch sử Riot",exact:true}).click();
  await expect(panel.getByRole("status")).toContainText("Đang chờ");
  await expect(panel).toHaveAttribute("aria-busy","true");
  await expect(panel.getByRole("alert")).toHaveCount(0);
  expect(runs).toBe(1);
  await page.screenshot({path:info.outputPath("sync-waiting.png"),fullPage:true});
  await page.clock.fastForward(10000);expect(runs).toBe(1); // Retry-After30s wins over10s.
  await page.clock.fastForward(20000);
  await expect(panel.getByText("Hoàn tất",{exact:true})).toBeVisible();
  await expect(panel).toHaveAttribute("aria-busy","false");
  expect(creates).toBe(1);expect(runs).toBe(2);expect(reads).toBe(1);expect(profiles).toBe(1);
  mode="http";runs=0;
  await panel.getByRole("button",{name:"Đồng bộ lịch sử Riot",exact:true}).click();
  await expect(panel.getByRole("status")).toContainText("Đang chờ");
  await page.clock.fastForward(10000);expect(runs).toBe(1);
  await page.clock.fastForward(20000);
  await expect(panel).toHaveAttribute("aria-busy","false");
  expect(runs).toBe(2);expect(creates).toBe(2);
  mode="network";runs=0;
  await panel.getByRole("button",{name:"Đồng bộ lịch sử Riot",exact:true}).click();
  await expect(panel.getByRole("status")).toContainText("Đang chờ");
  await page.clock.fastForward(10000);
  await expect(panel).toHaveAttribute("aria-busy","false");
  expect(runs).toBe(2);expect(creates).toBe(3); // recovered same ID via GET, no fourth create.
  mode="network";runs=0;
  await panel.getByRole("button",{name:"Đồng bộ lịch sử Riot",exact:true}).click();
  await expect(panel.getByRole("status")).toContainText("Đang chờ");
  const before=runs;
  await page.getByRole("link",{name:"Xếp hạng Linh hoạt",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Trận Linh hoạt đã nhập gần nhất",exact:true})).toBeVisible();
  await expect(panel.getByText("Chưa đồng bộ Linh hoạt.",{exact:true})).toBeVisible();
  await page.clock.fastForward(60000);
  expect(runs).toBe(before);
 }finally{
  if(ownerId){await db.team.deleteMany({where:{ownerId}});await db.player.deleteMany({where:{ownerId}});await db.user.delete({where:{id:ownerId}});}
  await db.$disconnect();
 }
});
