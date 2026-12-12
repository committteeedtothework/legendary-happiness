import { expect, test } from "@playwright/test";
import { createRelay } from "../../server/relay.mjs";
import { B, makeStack } from "../../src/data.js";

let relay, origin;
test.use({trace:"off"});
test.beforeAll(async()=>{
  relay=createRelay();
  const {port}=await relay.listen(0,"127.0.0.1");
  origin=`http://127.0.0.1:${port}`;
});
test.afterAll(()=>relay.close());

test("standalone Survival uses the new storage and farm interactions and restores them from a real save", async ({page}) => {
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.addInitScript(() => localStorage.setItem("dcsmcraft-settings",JSON.stringify({
    renderDistance:2,graphics:1,ambientVolume:0,musicEnabled:false,distantTerrain:false,
  })));
  await page.goto(origin);
  await page.waitForFunction(()=>window.dcsmcraft?.initialized);
  await page.locator("[data-action=create]").first().click();
  await page.locator("[name=seed]").fill("Beyond the Blocks");
  await page.locator("[name=mode][value=survival]").check();
  await page.locator("[data-action=start-world]").click();
  await page.waitForFunction(()=>dcsmcraft.running);
  await page.evaluate(({B,diamond})=>{
    const g=dcsmcraft,w=g.world,p=g.player;
    for (let x=0;x<8;x++) for (let z=0;z<8;z++) w.set(x,199,z,B.stone);
    Object.assign(p,{x:4.5,y:200,z:6.5,yaw:0,pitch:0,health:20,food:12,flying:false,vx:0,vy:0,vz:0});
    g.rules.doMobSpawning=false;
    g.entities=[];
    g.inventory.slots[9]=diamond;
    g.world.set(4,200,4,B.ender_chest);
    g.world.set(5,200,4,B.ender_chest);
    g.lastPlace=-10;
    g.target={x:4,y:200,z:4,id:B.ender_chest,normal:{x:0,y:0,z:1}};
    g.use();
  },{B,diamond:makeStack("diamond",3)});
  await expect(page.locator(".inventory-title")).toHaveText("Ender Chest");
  await page.locator('.slot[data-ref="inventory"][data-index="9"]').click();
  await page.locator('.slot[data-ref="container"][data-index="0"]').click();
  await expect(page.locator('.slot[data-ref="container"][data-index="0"]')).toHaveAttribute("aria-label",/Diamond/);
  await page.locator('[data-action=close-inv]').click();
  const result = await page.evaluate(async ({B,pie,cod})=>{
    const g=dcsmcraft;
    const use=(x,z)=>{
      g.lastPlace=-10;
      g.target={x,y:200,z,id:g.world.get(x,200,z),normal:{x:0,y:1,z:0}};
      g.use();
    };
    use(5,4);
    const linked=g.ui.container.slots[0]?.count;
    g.closeInventory();
    g.world.set(4,200,4,B.composter);
    g.inventory.slots[g.inventory.selected]=pie;
    for(let i=0;i<7;i++)use(4,4);
    g.world.set(3,200,4,B.cake);
    use(3,4);
    g.world.set(2,200,4,B.campfire);
    g.inventory.slots[g.inventory.selected]=cod;
    use(2,4);
    const before=g.id;
    await g.save();
    await g.loadWorld(before);
    return {
      linked,
      stored:g.player.enderChest?.[0]?.count,
      compost:g.world.get(4,200,4),
      cake:g.world.get(3,200,4),
      food:g.world.containers["2,200,4"]?.slots[0]?.id,
      generation:g.world.generationVersion,
    };
  },{B,pie:makeStack("pumpkin_pie",7),cod:makeStack("cod")});
  expect(result).toEqual({linked:3,stored:3,compost:B.composter_7,cake:B.cake_1,food:"cod",generation:16});
  expect(errors).toEqual([]);
});
