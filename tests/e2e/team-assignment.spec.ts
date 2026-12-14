import "dotenv/config";
import {test,expect} from "@playwright/test";
import {PrismaPg} from "@prisma/adapter-pg";
import {PrismaClient} from "../../src/generated/prisma/client";
import {hashPassword} from "../../src/modules/auth/password";
import {testDatabaseUrl} from "../database";
import {removeLineupFixtures} from "../fixtures/lineup-db";
test.use({trace:"off",actionTimeout:10000});
test("Admin creates multiple teams and assigns one HLV; reassignment revokes previous coach edits",async({page,playwright},info)=>{
 test.setTimeout(90000);
 const db=new PrismaClient({adapter:new PrismaPg({connectionString:testDatabaseUrl()})}),owners:string[]=[];
 const password=crypto.randomUUID(),origin="http://127.0.0.1:4173",headers={origin};
 const hlv=await playwright.request.newContext({baseURL:origin}),other=await playwright.request.newContext({baseURL:origin});
 try{
  const accounts=[];
  for(const role of ["ADMIN","USER","USER"] as const){
   const u=await db.user.create({data:{email:crypto.randomUUID()+"@example.test",passwordHash:await hashPassword(password),role,isDemo:true}});
   owners.push(u.id);accounts.push(u);
  }
  const [admin,a,b]=accounts;
  await page.request.post("/api/v1/auth/login",{headers,data:{email:admin.email,password}});
  await page.goto("/coach/teams");
  await page.locator('button[aria-haspopup="dialog"]').filter({hasText:"Tạo đội"}).click();
  const form=page.getByRole("dialog",{name:"Tạo đội",exact:true});
  await expect(form.getByRole("combobox",{name:"Loại đội",exact:true})).toHaveCount(0);
  await form.getByLabel("Tên đội",{exact:true}).fill("Đội chưa gán · A");
  await expect(form.getByRole("combobox",{name:"HLV được gán",exact:true})).toHaveValue("");
  await form.getByRole("button",{name:"Tạo đội",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Đội chưa gán · A",exact:true})).toBeVisible();
  await expect(page.locator("header .team-coach-label")).toHaveText("Chưa gán HLV · VN");
  const teamId=page.url().split("/").pop()!;
  expect((await db.team.findUniqueOrThrow({where:{id:teamId}})).kind).toBe("HOME");
  const second=await page.request.post("/api/v1/teams",{headers,data:{name:"Đội chưa gán · B",kind:"HOME",region:"VN"}});
  expect(second.status()).toBe(201);
  const secondTeam=(await second.json()).team;
  expect(await db.team.count({where:{ownerId:admin.id,kind:"HOME",coachId:null}})).toBe(2);
  await page.goto("/coach/accounts");
  const row=page.locator("details").filter({has:page.locator("summary").filter({hasText:a.email})});
  await row.locator("summary").click();
  const assignment=row.getByRole("form",{name:"Gán đội",exact:true});
  await assignment.getByRole("combobox",{name:"Đội được gán",exact:true}).selectOption(teamId);
  await assignment.getByRole("button",{name:"Lưu gán đội",exact:true}).click();
  await expect(assignment.getByRole("status")).toContainText("Đã cập nhật");
  await page.screenshot({path:info.outputPath("account-team-assignment.png"),fullPage:true});
  await hlv.post("/api/v1/auth/login",{headers,data:{email:a.email,password}});
  await other.post("/api/v1/auth/login",{headers,data:{email:b.email,password}});
  const directory=await (await hlv.get("/api/v1/teams")).json();
  expect(directory.teams.every((t:Record<string,unknown>)=>!("coach" in t)&&!("email" in t))).toBe(true);
  expect((await hlv.patch("/api/v1/teams/"+teamId,{headers,data:{name:"Đội HLV sửa"}})).status()).toBe(200);
  expect((await other.patch("/api/v1/teams/"+teamId,{headers,data:{name:"Sai quyền"}})).status()).toBe(404);
  const privatePlayer=await db.player.create({data:{ownerId:admin.id,displayName:"Hồ sơ riêng Admin",gameName:"Private",tagLine:"FIXTURE",platform:"VN2"}});
  expect((await hlv.post("/api/v1/teams/"+teamId+"/roster",{headers,data:{playerId:privatePlayer.id,primaryRole:"TOP",eligibleRoles:["TOP"]}})).status()).toBe(404);
  expect((await hlv.put("/api/v1/accounts/"+a.id+"/team",{headers,data:{teamId:secondTeam.id,expectedTeamId:teamId}})).status()).toBe(403);
  await page.request.post("/api/v1/auth/logout",{headers,data:{}});
  await page.request.post("/api/v1/auth/login",{headers,data:{email:a.email,password}});
  await page.goto("/coach");
  await page.getByRole("link",{name:/^Đội của tôi/}).click();
  await expect(page.getByRole("heading",{name:"Đội HLV sửa",exact:true})).toBeVisible();
  await expect(page.locator("header .team-coach-label")).toHaveText("HLV: "+a.email+" · VN");
  await page.getByText("Sửa thông tin đội",{exact:true}).click();
  await page.getByLabel("Tên đội",{exact:true}).fill("Đội đã gán cho HLV");
  await page.getByRole("button",{name:"Lưu thông tin đội",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Đội đã gán cho HLV",exact:true})).toBeVisible();
  await page.request.post("/api/v1/auth/logout",{headers,data:{}});
  await page.request.post("/api/v1/auth/login",{headers,data:{email:admin.email,password}});
  expect((await page.request.put("/api/v1/accounts/"+a.id+"/team",{headers,data:{teamId:null,expectedTeamId:teamId}})).status()).toBe(200);
  expect((await page.request.put("/api/v1/accounts/"+b.id+"/team",{headers,data:{teamId,expectedTeamId:null}})).status()).toBe(200);
  expect((await hlv.patch("/api/v1/teams/"+teamId,{headers,data:{name:"HLV cũ"}})).status()).toBe(404);
  expect((await other.patch("/api/v1/teams/"+teamId,{headers,data:{name:"HLV mới"}})).status()).toBe(200);
  expect((await db.team.findUniqueOrThrow({where:{id:teamId}})).ownerId).toBe(admin.id);
 }finally{
  await Promise.allSettled([hlv.dispose(),other.dispose()]);
  try{await removeLineupFixtures(db,owners);}finally{await db.$disconnect();}
 }
});
