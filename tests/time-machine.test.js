import test from "node:test";
import assert from "node:assert/strict";
import {
  B,
  BLOCKS,
  ITEMS,
  CREATIVE_ITEMS,
  RECIPES,
  makeStack,
} from "../src/data.js";
import { World } from "../src/world.js";
import { Inventory, matchRecipe } from "../src/inventory.js";
import { TimeMachine } from "../src/time-machine.js";
import {
  captureTimeline,
  initialTimelines,
  restoreTimeRecord,
  safeTimeArrival,
  countTimeStones,
  consumeTimeStones,
} from "../src/time-travel.js";
import { rewardTimeStone } from "../src/time-stones.js";
import { blockParts } from "../src/block-shapes.js";
function fixture() {
  const w = new World("Timeline tests");
  for (let x = 0; x < 8; x++)
    for (let z = 0; z < 8; z++) {
      w.set(x, 199, z, B.stone);
      for (let y = 200; y < 204; y++) w.set(x, y, z, B.air);
    }
  w.set(3, 200, 3, B.time_machine);
  const g = {
    active: true,
    dimension: "overworld",
    world: w,
    realms: {},
    entities: [],
    drops: [],
    time: 6000,
    tickCount: 100,
    spawn: { x: 4.5, y: 200, z: 4.5 },
    player: { x: 3.5, y: 200, z: 5.5, yaw: 0, pitch: 0, health: 20, xp: 47 },
    inventory: new Inventory(),
    portalLinks: {},
    renderer: { setWorld() {}, loadAround() {} },
    ui: { updateHotbar() {}, announce() {} },
    multiplayer: { connected: false },
    save: async () => ({ status: "durable" }),
    resume() {
      g.running = true;
    },
  };
  const m = Object.create(TimeMachine.prototype);
  m.g = g;
  m.record = restoreTimeRecord();
  m.site = { x: 3, y: 200, z: 3 };
  m.busy = false;
  m.panel = () => {};
  m.update = () => {};
  m.flash = { classList: { remove() {}, add() {} }, offsetWidth: 0 };
  g.timeMachine = m;
  return { g, m };
}
test("new block IDs, recipe and Creative powered item are appended and valid", () => {
  assert.equal(B.time_machine, 2637);
  assert.equal(B.powered_time_machine, 2638);
  assert.equal(RECIPES.find(r=>r.id==="time_machine").result, "time_machine");
  assert.ok(CREATIVE_ITEMS.includes("powered_time_machine"));
  assert.equal(BLOCKS[ITEMS.powered_time_machine.block].powered, true);
  const r = RECIPES.find(r=>r.id==="time_machine"),
    grid = r.pattern.flatMap((row) => [...row].map((k) => makeStack(r.key[k])));
  assert.equal(matchRecipe(grid, 3)?.result, "time_machine");
  assert.equal(blockParts(B.time_machine).length, 8);
});
test("activation consumes three stones across stacks, persists power, and never consumes a second charge", async () => {
  const { g, m } = fixture();
  g.inventory.slots[0] = makeStack("time_stone", 2);
  g.inventory.slots[8] = makeStack("time_stone", 2);
  assert.equal(await m.activate(), true);
  assert.equal(countTimeStones(g.inventory), 1);
  assert.equal(g.world.get(3, 200, 3), B.powered_time_machine);
  assert.equal(await m.activate(), false);
  assert.equal(countTimeStones(g.inventory), 1);
  assert.equal(BLOCKS[B.powered_time_machine].drop, "powered_time_machine");
});
test("insufficient stones and failed activation preserve inventory and the unpowered machine", async () => {
  const { g, m } = fixture();
  g.inventory.slots[0] = makeStack("time_stone", 2);
  assert.equal(await m.activate(), false);
  assert.equal(countTimeStones(g.inventory), 2);
  g.inventory.slots[0].count = 3;
  g.save = async () => {
    throw Error("disk full");
  };
  assert.equal(await m.activate(), false);
  assert.equal(countTimeStones(g.inventory), 3);
  assert.equal(g.world.get(3, 200, 3), B.time_machine);
  assert.equal(m.busy, false);
});
test("travel preserves independent builds, containers, dimensions, inventory and boss progress across era switches", async () => {
  const { g, m } = fixture();
  g.world.set(3, 200, 3, B.powered_time_machine);
  g.inventory.slots[0] = makeStack("diamond", 7);
  g.giganto = { record: { ledger: ["one-win"] } };
  g.world.set(6, 200, 6, B.gold_block);
  g.world.containers["6,200,6"] = { slots: [makeStack("apple", 3)] };
  assert.equal(await m.travel("past"), true);
  assert.equal(m.record.era, "past");
  assert.equal(g.world.get(6, 200, 6), B.gold_block);
  g.world.set(6, 200, 6, B.copper_block);
  g.world.containers["6,200,6"].slots[0].count = 1;
  m.site = { x: 3, y: 200, z: 3 };
  assert.equal(await m.travel("future"), true);
  assert.equal(g.world.get(6, 200, 6), B.gold_block);
  assert.ok(g.time >= 7 * 24000);
  g.world.set(6, 200, 6, B.iron_block);
  m.site = { x: 3, y: 200, z: 3 };
  assert.equal(await m.travel("present"), true);
  assert.equal(g.world.get(6, 200, 6), B.gold_block);
  assert.equal(g.world.containers["6,200,6"].slots[0].count, 3);
  m.site = { x: 3, y: 200, z: 3 };
  assert.equal(await m.travel("past"), true);
  assert.equal(g.world.get(6, 200, 6), B.copper_block);
  assert.equal(g.world.containers["6,200,6"].slots[0].count, 1);
  assert.equal(g.inventory.slots[0].count, 7);
  assert.equal(g.player.xp, 47);
  assert.deepEqual(g.giganto.record.ledger, ["one-win"]);
  assert.equal(g.tickCount, 100);
  const exported = m.export();
  assert.ok(!exported.archives.past);
  assert.equal(restoreTimeRecord(exported).era, "past");
});
test("a failed target save restores source worlds, position, time and timeline archives", async () => {
  const { g, m } = fixture();
  g.world.set(3, 200, 3, B.powered_time_machine);
  const old = {
    world: g.world,
    realms: g.realms,
    player: { ...g.player },
    time: g.time,
  };
  let saves = 0;
  g.save = async () => {
    if (++saves === 2) throw Error("disk full");
  };
  assert.equal(await m.travel("future"), false);
  assert.equal(m.record.era, "present");
  assert.equal(m.record.seed, null);
  assert.equal(g.world, old.world);
  assert.equal(g.realms, old.realms);
  assert.deepEqual(g.player, old.player);
  assert.equal(g.time, old.time);
  assert.equal(m.busy, false);
});
test("unsafe arrival searches clear ground without overwriting builds; unknown archives are rejected", () => {
  const { g } = fixture();
  g.world.set(3, 200, 5, B.obsidian);
  const edits = JSON.stringify(g.world.exportEdits());
  const p = safeTimeArrival(g.world, g.player);
  assert.ok(p.x !== 3.5 || p.z !== 5.5 || p.y > 201);
  assert.equal(JSON.stringify(g.world.exportEdits()), edits);
  const a = captureTimeline(g);
  assert.deepEqual(initialTimelines(a).present, a);
  assert.equal(
    restoreTimeRecord({ version: 1, era: "void", archives: {} }),
    null,
  );
  assert.equal(
    restoreTimeRecord({
      version: 1,
      era: "past",
      archives: { past: { time: NaN } },
    }),
    null,
  );
});
test("stones are never lost to a full inventory and insufficient consumption is atomic", () => {
  const { g } = fixture();
  g.inventory.slots = Array.from({ length: 36 }, () => makeStack("stone", 64));
  rewardTimeStone(g, "biolizard:1");
  assert.equal(g.drops[0].id, "time_stone");
  assert.equal(g.drops[0].count, 1);
  assert.equal(consumeTimeStones(g.inventory), false);
  assert.equal(countTimeStones(g.inventory), 0);
});
