import test from "node:test";
import assert from "node:assert/strict";
import { B, BLOCKS, ITEMS, RECIPES, makeStack } from "../src/data.js";
import { World } from "../src/world.js";
import { Inventory } from "../src/inventory.js";
import { createPlayer } from "../src/physics.js";
import { dropItem } from "../src/simulation.js";
import { useEdition } from "../src/edition-interactions.js";
import { advanceFarmCell, hydratedSoil, useFarm, tickFarmStation } from "../src/farm.js";
import { blockHarvest } from "../src/harvest.js";
import { useAutomation, tickHopper } from "../src/automation.js";
import { enderStorage, menuStillValid, worldInteractionSnapshot } from "../src/world-interactions.js";
import { castFishing, fishingCatch, isOpenFishingWater, tickFishing } from "../src/fishing.js";
import { useFishingRod } from "../src/aquatic-gear.js";
import { brewResult, POTIONS } from "../src/brewing-data.js";
import { drinkPotion, tickBrewingStand } from "../src/brewing.js";
import { beginFood, tickFood } from "../src/food-use.js";
import { achievementState, recordAchievement } from "../src/achievements.js";

function fixture() {
  const world = new World("beyond-the-blocks",{},"overworld",15);
  world.ensure(0,0);
  return {
    active:true,running:true,mode:"survival",world,tickCount:0,difficulty:"normal",
    player:createPlayer({x:6.5,y:200,z:9.5}),inventory:new Inventory(),
    entities:[],drops:[],renderer:{action() {}},audio:{tone() {}},
    ui:{updateHotbar() {},updateHUD() {},toast() {}},
  };
}
function target(g,x,y,z,normal={x:0,y:1,z:0}) {
  g.target={x,y,z,id:g.world.get(x,y,z),normal};
}
function hand(g,id,count) { g.inventory.slots[0] = id ? makeStack(id,count) : null; }
function restored(world) {
  const r = new World(world.seed,world.exportEdits(),world.dimension,world.generationVersion);
  r.containers = structuredClone(world.containers);
  return r;
}

test("existing worlds can acquire melon and pumpkin farming, and fruit harvest retains the mature stem", () => {
  const g = fixture(), w = g.world;
  w.set(4,199,4,B.farmland);
  w.set(7,200,4,B.water);
  w.set(5,199,4,B.dirt);
  assert.ok(hydratedSoil(w,4,199,4));
  target(g,4,199,4);
  hand(g,"melon_seeds");
  assert.equal(useEdition(g),true);
  assert.equal(g.inventory.held,null);
  for (let i = 0; i < 4; i++) advanceFarmCell(w,4,200,4,w.get(4,200,4));
  assert.equal(w.get(4,200,4),B.melon_stem__3);
  assert.equal(w.get(5,200,4),B.melon);
  assert.deepEqual(blockHarvest(B.melon,null,null,()=>0).drops,[makeStack("melon_slice",3)]);
  assert.equal(restored(w).get(4,200,4),B.melon_stem__3);
  assert.ok(RECIPES.some(r => r.result === "melon_seeds"));
  assert.ok(RECIPES.some(r => r.result === "pumpkin_seeds"));
});

test("cocoa requires a jungle side, bone meal advances it, and removing the log releases beans once", () => {
  const g = fixture(), w = g.world, side = {x:1,y:0,z:0};
  w.set(5,200,4,B.jungle_log);
  target(g,5,200,4,side);
  hand(g,"cocoa_beans");
  assert.ok(useFarm(g,dropItem));
  assert.equal(w.get(6,200,4),B.cocoa_0_3);
  hand(g,"bone_meal",2);
  for (let i = 0; i < 2; i++) {
    target(g,6,200,4,side);
    assert.ok(useFarm(g,dropItem));
  }
  assert.equal(w.get(6,200,4),B.cocoa_2_3);
  w.set(5,200,4,B.air);
  for(let i=0;i<5;i++) w.simulate(g.player);
  assert.equal(w.get(6,200,4),B.air);
  assert.deepEqual(w.dynamicDrops.map(({id,count})=>[id,count]),[["cocoa_beans",3]]);
});

test("composting, servings and campfire cooking retain exact state and ingredients across reload", () => {
  const g = fixture(), w = g.world;
  w.set(4,200,4,B.composter);
  hand(g,"pumpkin_pie",7);
  for (let i=0;i<7;i++) {
    target(g,4,200,4);
    assert.ok(useFarm(g,dropItem));
  }
  assert.equal(w.get(4,200,4),B.composter_7);
  g.world = restored(w);
  g.world.ensure(0,0);
  const progress = g.world.containers["4,200,4"];
  for(let i=0;i<20;i++) tickFarmStation(g,progress,"4,200,4",4,200,4,dropItem);
  target(g,4,200,4);
  useFarm(g,dropItem);
  assert.equal(g.world.get(4,200,4),B.composter);
  assert.deepEqual(g.drops.map(d=>d.id),["bone_meal"]);
  g.world.set(5,200,4,B.cake);
  g.player.food = 18;
  target(g,5,200,4);
  useFarm(g,dropItem);
  assert.equal(g.player.food,20);
  assert.equal(g.world.get(5,200,4),B.cake_1);
  const r = restored(g.world);
  assert.equal(r.get(5,200,4),B.cake_1);
  g.world.set(6,200,4,B.campfire);
  target(g,6,200,4); hand(g,"cod",5);
  for(let i=0;i<5;i++) useFarm(g,dropItem);
  assert.equal(g.inventory.held.count,1);
  const cook = g.world.containers["6,200,4"];
  for(let i=0;i<599;i++) tickFarmStation(g,cook,"6,200,4",6,200,4,dropItem);
  assert.equal(g.drops.length,1);
  g.world=restored(g.world);g.world.ensure(0,0);
  const starter=g.world.containers["6,200,4"];
  tickFarmStation(g,starter,"6,200,4",6,200,4,dropItem);
  assert.equal(g.drops.filter(d=>d.id==="cooked_cod").length,4);
  assert.equal(g.world.containers["6,200,4"],undefined);
});

test("composters, cake and Ender Chests are legitimate Survival crafting outputs", () => {
  for (const recipe of RECIPES.filter(r=>["composter","cake","ender_chest","campfire","hopper","lever","redstone_lamp"].includes(r.id))) {
    const inv=new Inventory();
    recipe.pattern.forEach((row,y) => [...row].forEach((letter,x) => {
      if(letter===" ")return;
      const candidate=recipe.key[letter];
      inv.craft[y*3+x]=makeStack(Array.isArray(candidate) ? candidate[0] : candidate);
    }));
    assert.ok(inv.craftOne(3,"table"),recipe.id);
    assert.equal(inv.cursor.id,recipe.result);
    if(recipe.id==="cake")assert.deepEqual(inv.craft.slice(0,3).map(s=>s?.id),["bucket","bucket","bucket"]);
  }
});

test("concrete only hardens with real water contact, including a fall into water", () => {
  const g=fixture(),w=g.world;
  for(const x of [4,8,12]) w.set(x,197,4,B.stone);
  w.set(4,198,4,B.white_concrete_powder);
  w.set(5,198,4,B.water);
  w.set(8,198,4,B.red_concrete_powder);
  w.set(12,198,4,B.water);
  w.set(12,200,4,B.blue_concrete_powder);
  for(let i=0;i<4;i++) w.simulate(g.player);
  assert.equal(w.get(4,198,4),B.white_concrete);
  assert.equal(w.get(8,198,4),B.red_concrete_powder);
  assert.equal(w.get(12,198,4),B.blue_concrete);
});

test("redstone crosses a loaded chunk boundary, drives a lamp, and loses power after a switch is removed", () => {
  const g=fixture(),w=g.world;
  for(let x=10;x<30;x++)w.set(x,199,3,B.stone);
  w.set(10,200,3,B.lever);
  w.set(27,200,3,B.redstone_lamp);
  w.set(22,200,2,B.redstone_lamp);
  for(let x=11;x<27;x++)w.set(x,200,3,B.redstone_wire);
  target(g,10,200,3);
  assert.ok(useAutomation(g));
  for(let i=0;i<3;i++)w.simulate(g.player);
  assert.equal(BLOCKS[w.get(16,200,3)].signal,10);
  assert.equal(w.get(22,200,2),B.redstone_lamp_on);
  assert.equal(w.get(27,200,3),B.redstone_lamp);
  w.set(10,200,3,B.air);
  for(let i=0;i<4;i++)w.simulate(g.player);
  assert.equal(w.get(22,200,2),B.redstone_lamp);
  assert.equal(BLOCKS[w.get(16,200,3)].signal,0);
});

test("a hopper takes only furnace output and deposits one item into a real storage inventory", () => {
  const g=fixture(),w=g.world;
  w.set(5,199,5,B.chest);
  w.set(5,200,5,B.hopper);
  w.set(5,201,5,B.furnace);
  const slots=[makeStack("raw_iron",3),makeStack("coal",2),makeStack("iron_ingot",2)];
  w.containers["5,201,5"]={type:"furnace",slots};
  target(g,5,200,5);
  g.openInventory=(type,c) => { assert.equal(type,"chest");assert.equal(c.slots.length,5); };
  assert.ok(useAutomation(g));
  const h=w.containers["5,200,5"];
  for(let i=0;i<24;i++)tickHopper(g,h,5,200,5);
  assert.equal(w.containers["5,199,5"].slots[0].count,2);
  assert.equal(w.containers["5,199,5"].slots[0].id,"iron_ingot");
  assert.equal(slots[0].count,3);
  assert.equal(slots[1].count,2);
  assert.equal(slots[2],null);
});

test("Ender storage is private to one player and only usable while the lid remains accessible", () => {
  const g=fixture(),t={x:6,y:200,z:8,id:B.ender_chest};
  const guest=createPlayer({x:6.5,y:200,z:9.5});
  g.world.set(t.x,t.y,t.z,t.id);
  const first=enderStorage(g.player);
  first.slots[0]=makeStack("diamond",3);
  assert.ok(menuStillValid(g,{target:t,container:first},g.player));
  assert.ok(!menuStillValid(g,{target:t,container:first},guest));
  assert.equal(enderStorage(guest).slots[0],null);
  assert.equal(enderStorage(structuredClone(g.player)).slots[0].count,3);
  assert.ok(worldInteractionSnapshot(g).blocks.every(b=>!b.contents));
  g.world.set(t.x,t.y+1,t.z,B.stone);
  assert.ok(!menuStillValid(g,{target:t,container:first},g.player));
});

test("fishing uses source-water volume, valid bite timing and the held slot", () => {
  const g=fixture(),w=g.world;
  for(let x=4;x<=8;x++)
    for(let z=1;z<=7;z++)
      for(let y=197;y<=199;y++)w.set(x,y,z,B.water);
  assert.ok(isOpenFishingWater(w,6,199,4));
  assert.equal(fishingCatch(true,0,()=>0.999)[0],"treasure");
  assert.equal(fishingCatch(false,0,()=>0.999)[0],"junk");
  w.set(5,200,4,B.stone);
  assert.ok(!isOpenFishingWater(w,6,199,4));
  w.set(5,200,4,B.air);
  hand(g,"fishing_rod");
  g.player.pitch=-0.46;
  assert.ok(castFishing(g));
  const bite=g.player.fishing.bite;
  g.tickCount=bite-1;
  useFishingRod(g);
  assert.equal(g.drops.length,0);
  assert.equal(g.inventory.held.durability,64);
  assert.ok(castFishing(g));
  g.tickCount=g.player.fishing.bite;
  tickFishing(g);
  useFishingRod(g);
  assert.equal(g.drops.length,1);
  assert.equal(g.inventory.held.durability,63);
  assert.equal(g.player.fishing,undefined);
});

test("brewing persists a mixed batch, applies variants and charges exactly one ingredient and one fuel", () => {
  const g=fixture();
  const c={slots:[makeStack("swiftness_potion"),makeStack("poison_potion"),makeStack("healing_potion"),makeStack("redstone",2),makeStack("blaze_powder")],progress:0};
  for(let i=0;i<398;i++)tickBrewingStand(g,c,6,200,8);
  const s=structuredClone(c);
  for(let i=0;i<2;i++)tickBrewingStand(g,s,6,200,8);
  assert.deepEqual(s.slots.slice(0,3).map(s=>s.id),["long_swiftness_potion","long_poison_potion","healing_potion"]);
  assert.equal(s.slots[3].count,1);
  assert.equal(s.fuel,19);
  assert.equal(brewResult("swiftness_potion","fermented_spider_eye"),"slowness_potion");
  assert.equal(brewResult("long_strength_potion","glowstone_dust"),null);
  hand(g,"long_swiftness_potion");
  drinkPotion(g,g.inventory.held.id);
  assert.equal(g.player.effects.speed.ticks,9600);
  assert.equal(g.inventory.held.id,"glass_bottle");
  assert.ok([...POTIONS.keys()].every(id=>ITEMS[id]));
});

test("food takes time, cancels on slot change, and returns dish and stew metadata safely", () => {
  const g=fixture();
  g.player.food=10;
  const recipe=RECIPES.find(r=>r.id==="edition:suspicious_stew_from_poppy");
  recipe.ingredients.forEach((ingredient,i)=>g.inventory.craft[i]=makeStack(Array.isArray(ingredient) ? ingredient[0] : ingredient));
  assert.ok(g.inventory.craftOne(2));
  g.inventory.slots[0]=g.inventory.cursor;g.inventory.cursor=null;
  assert.equal(g.inventory.held.stewFlower,"poppy");
  assert.ok(beginFood(g));
  g.tickCount=31;
  tickFood(g,dropItem);
  assert.equal(g.player.food,10);
  g.inventory.selected=1;
  tickFood(g,dropItem);
  g.inventory.selected=0;
  assert.ok(beginFood(g));
  g.tickCount+=32;
  tickFood(g,dropItem);
  assert.equal(g.inventory.held.id,"bowl");
  assert.equal(g.player.effects.night_vision.ticks,100);
});

test("the new achievement prerequisites preserve recorded progress and individual players", () => {
  const g=fixture(),another=fixture();
  recordAchievement(g,"drink-potion",{key:"strong"});
  assert.equal(achievementState(g.player).unlocked.potent_brew,undefined);
  recordAchievement(g,"craft",{item:"brewing_stand"});
  assert.ok(achievementState(g.player).unlocked.potent_brew);
  assert.equal(achievementState(another.player).unlocked.potent_brew,undefined);
});

test("a pressure plate opens an oak door, releases it after stepping off, and keeps neighboring block power bounded", async () => {
  const {tickPressurePlates}=await import("../src/automation.js");
  const {placeDoor,doorAt}=await import("../src/doors.js");
  const g=fixture(),w=g.world;
  for(let x=4;x<10;x++)w.set(x,199,5,B.stone);
  w.set(4,200,5,B.stone_pressure_plate);
  w.set(5,200,5,B.redstone_wire);
  assert.ok(placeDoor(w,6,200,5,0,[]));
  const body={x:4.5,y:200,z:5.5,health:20};
  tickPressurePlates(w,[body]);
  w.simulate(g.player,96,[body]);
  assert.ok(doorAt(w,6,200,5).open);
  assert.equal(BLOCKS[w.get(5,200,5)].signal,15);
  tickPressurePlates(w,[]);
  w.simulate(g.player,96,[]);
  assert.equal(doorAt(w,6,200,5).open,false);
  assert.equal(BLOCKS[w.get(5,200,5)].signal,0);
});
