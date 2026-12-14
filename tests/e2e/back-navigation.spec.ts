import "dotenv/config";
import { expect, test } from "@playwright/test";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client";
import { seedDemo } from "../../prisma/demo";
import { removeLineupFixtures } from "../fixtures/lineup-db";
import { testDatabaseUrl } from "../database";

test.use({ trace: "off" });
test("returns to the functional parent regardless of visit history and removes duplicate back links", async ({ page }, info) => {
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: testDatabaseUrl() }) });
  const login = { email: crypto.randomUUID()+"@example.test", password: crypto.randomUUID() };
  const owners: string[] = [];
  try {
    const home = await seedDemo(db, login.email, login.password);
    owners.push(home.coachId);
    const player = await db.player.create({ data: { ownerId:home.coachId, displayName:"Back Fixture", gameName:"Back", tagLine:"VN", platform:"VN2" } });
    expect((await page.request.post("/api/v1/auth/login", { headers:{origin:"http://127.0.0.1:4173"}, data:login })).status()).toBe(200);
    const back = () => page.locator("main header").getByRole("link",{name:"Quay lại",exact:true});
    for (const path of ["teams","players?team=others","preparations","tournaments","sync"]) {
      await page.goto("/coach/"+path);
      await expect(page.locator("main h1")).toBeVisible();
      await expect(back()).toHaveCount(0);
    }
    // Visiting from Sync must still return to the player directory, the functional parent.
    await page.getByRole("link",{name:player.displayName,exact:true}).click();
    await expect(back()).toBeVisible();
    await back().click();
    await expect(page).toHaveURL(/\/coach\/players$/);
    await expect(back()).toHaveCount(0);

    await page.goto("/coach/players/"+player.id+"?queueId=440");
    await page.getByRole("link",{name:"Phân tích theo vai trò →",exact:true}).click();
    await expect(page).toHaveURL(/analytics\?queueId=440$/);
    await expect(back()).toHaveAttribute("href","/coach/players/"+player.id+"?queueId=440");
    await expect(page.getByRole("link",{name:"← Hồ sơ cầu thủ",exact:true})).toHaveCount(0);
    await page.reload();
    await back().click();
    await expect(page).toHaveURL("/coach/players/"+player.id+"?queueId=440");
    await expect(page.getByRole("link",{name:"Xếp hạng Linh hoạt",exact:true})).toHaveAttribute("aria-current","page");

    await db.teamRoster.create({data:{ownerId:home.coachId,teamId:home.teamId,playerId:player.id,teamKind:"HOME",homeSlot:1,primaryRole:"TOP",eligibleRoles:["TOP"]}});
    await page.goto("/coach/teams/"+home.teamId);
    await page.getByRole("link",{name:player.displayName,exact:true}).click();
    await expect(back()).toHaveAttribute("href","/coach/teams/"+home.teamId);
    await page.getByRole("link",{name:"Xếp hạng Linh hoạt",exact:true}).click();
    await expect(page).toHaveURL(url=>url.searchParams.get("fromTeam")===home.teamId&&url.searchParams.get("queueId")==="440");
    await page.getByRole("link",{name:"Phân tích theo vai trò →",exact:true}).click();
    await page.getByRole("navigation",{name:"Vai trò phân tích"}).getByRole("link",{name:"MID",exact:true}).click();
    await page.reload();
    await back().click();
    await expect(page).toHaveURL("/coach/players/"+player.id+"?queueId=440&fromTeam="+home.teamId);
    await expect(back()).toHaveAttribute("href","/coach/teams/"+home.teamId);
    await page.reload();
    await back().click();
    await expect(page).toHaveURL("/coach/teams/"+home.teamId);
    await expect(back()).toHaveAttribute("href","/coach/teams");
    await page.setViewportSize({width:390,height:844});
    await expect(back()).toBeInViewport();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:info.outputPath("back-button-mobile.png"),fullPage:true});
    await page.emulateMedia({media:"print"});
    await expect(back()).toBeHidden();
    await page.emulateMedia({media:"screen"});

    // Only a team UUID can become context; URLs and duplicate query inputs are ignored.
    await page.goto("/coach/players/"+player.id+"?fromTeam="+encodeURIComponent("https://example.com"));
    await expect(back()).toHaveAttribute("href","/coach/players");
    await page.goto("/coach/players/"+player.id+"?fromTeam="+home.teamId+"&fromTeam=invalid");
    await expect(back()).toHaveAttribute("href","/coach/players");

    // Direct entry uses the same parent, including the selected queue.
    const direct = await page.context().newPage();
    try {
      await direct.goto("/coach/players/"+player.id+"/analytics?queueId=440");
      await direct.locator("main header").getByRole("link",{name:"Quay lại",exact:true}).click();
      await expect(direct).toHaveURL("/coach/players/"+player.id+"?queueId=440");
    } finally { await direct.close(); }
  } finally {
    try { await removeLineupFixtures(db,owners); } finally { await db.$disconnect(); }
  }
});
