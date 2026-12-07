import { tickHeavenDrops } from "../src/heaven.js";
import { Inventory } from "../src/inventory.js";
import { multiplayerGame } from "../src/pvp.js";
import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {
  Heaven,
  heavenEligible,
  restoreHeaven,
  HEAVEN_DEATH_CHANCE,
  SKY_DURATION,
} from "../src/heaven.js";
import { World } from "../src/world.js";
import { B } from "../src/data.js";
import { restoreRealm, exportRealm } from "../src/realms.js";
import { HEAVEN_SPAWN, heavenColumn } from "../src/heaven-terrain.js";
import { collides } from "../src/physics.js";
import { createJesus, HeavenVisuals } from "../src/heaven-visuals.js";
import { mockCanvas } from "./helpers/mock-canvas.js";
const game = () => ({
  active: true,
  running: true,
  mode: "survival",
  dimension: "overworld",
  player: { health: 0, x: 0, y: 130, z: 0, yaw: 0, pitch: 1, xp: 3 },
  world: { skyHeight: () => 0 },
  pause() {
    this.running = false;
  },
  resume() {
    this.running = true;
  },
  save: async () => {},
  ui: {
    setScreen(s) {
      this.screen = s;
    },
    play() {
      this.screen = "play";
    },
    toast() {},
  },
  renderer: { loadAround() {} },
});
test("Heaven rolls once per eligible death at the exact five-percent boundary and never during co-op or encounters", () => {
  assert.equal(HEAVEN_DEATH_CHANCE, 0.05);
  let calls = 0;
  const g = game(),
    h = new Heaven(g, {
      random: () => {
        calls++;
        return 0.049;
      },
    });
  assert.equal(h.death(), true);
  assert.equal(h.death(), true);
  assert.equal(calls, 1);
  assert.equal(h.export().deaths, 1);
  for (const patch of [
    { mode: "creative" },
    { dimension: "end" },
    { dimension: "cinderwild" },
    { multiplayer: { connected: true } },
    { multiplayer: { isGuest: true } },
    { giganto: { active: true } },
    { biolizard: { active: true } },
    { verity: { active: true } },
  ])
    assert.equal(heavenEligible(Object.assign(game(), patch)), false);
  assert.equal(new Heaven(game(), { random: () => 0.05 }).death(), false);
  const alive = game();
  alive.player.health = 20;
  assert.equal(new Heaven(alive, { random: () => 0 }).death(), false);
});
test("visits preserve progression, the pending transition is consumed once, and return uses the original respawn", () => {
  const g = game(),
    old = g.player;
  old.standData = { xp: 40, trial: null, summoned: true, transformed: true };
  const h = new Heaven(g, {
    random: () => 0,
    changeRealm(g, dim) {
      g.dimension = dim;
    },
  });
  g.heaven = h;
  assert.equal(h.death(), true);
  h.update(0.02);
  assert.equal(g.dimension, "heaven");
  assert.equal(g.player.health, 20);
  assert.equal(g.player.xp, 3);
  assert.equal(g.player.standData.xp, 40);
  assert.equal(g.player.standData.transformed, false);
  assert.equal(h.export().visits, 1);
  assert.equal(h.enter(), false);
  assert.equal(g.ui.screen, "heaven");
  h.explore();
  assert.equal(g.running, true);
  assert.equal(h.export().choice, false);
  Object.assign(g.player, { y: 30, vx: 20, vy: -30 });
  h.update(0.1);
  assert.equal(g.player.y, HEAVEN_SPAWN.y);
  assert.equal(g.player.vx, 0);
  let returns = 0;
  g.respawn = () => {
    returns++;
    g.dimension = "overworld";
  };
  assert.equal(h.returnToOverworld(), true);
  assert.equal(h.returnToOverworld(), false);
  assert.equal(returns, 1);
});
test("old and malformed records are safe; pending/choice and visit count survive serialization", () => {
  assert.deepEqual(restoreHeaven(), {
    version: 1,
    pending: false,
    choice: false,
    visits: 0,
    deaths: 0,
  });
  assert.equal(
    restoreHeaven({ version: 1, visits: -3, deaths: Infinity }).visits,
    0,
  );
  const r = { version: 1, pending: true, choice: false, visits: 7, deaths: 20 };
  assert.deepEqual(restoreHeaven(JSON.parse(JSON.stringify(r))), r);
});
test("sky appearances require looking upward with an uncovered sky, expire, pause, and respect cooldown", () => {
  const g = game();
  g.player.health = 20;
  let rolls = 0;
  const h = new Heaven(g, {
    random: () => {
      rolls++;
      return 0;
    },
  });
  g.player.pitch = 0;
  h.update(45);
  assert.equal(h.sky, null);
  assert.equal(rolls, 0);
  g.player.pitch = 1;
  g.world.skyHeight = () => 160;
  h.update(45);
  assert.equal(h.sky, null);
  g.world.skyHeight = () => 0;
  h.update(45);
  assert.ok(h.sky);
  assert.equal(rolls, 1);
  h.update(SKY_DURATION);
  assert.equal(h.sky, null);
  h.update(30);
  assert.equal(h.sky, null);
  assert.equal(rolls, 1);
  g.running = false;
  h.sky = { age: 1, yaw: 0 };
  h.update(0.1);
  assert.equal(h.sky, null);
});
test("Heaven has deterministic safe islands, connected bridges, an intact Overworld and no editable/harvestable structures", () => {
  const a = new World("Heaven test", {}, "heaven"),
    b = new World("Heaven test", {}, "heaven");
  assert.deepEqual(a.findSpawn(), HEAVEN_SPAWN);
  assert.equal(collides(a, HEAVEN_SPAWN), false);
  assert.ok(a.solid(0.5, 128, 23.5));
  for (const [x, z] of [
    [0, 0],
    [50, 0],
    [-50, 0],
    [0, 50],
    [0, -50],
    [70, 0],
  ])
    assert.equal(heavenColumn(x, z).void, false);
  assert.equal(heavenColumn(150, 150).void, true);
  assert.equal(a.get(150, 128, 150), B.air);
  assert.deepEqual(a.ensure(0, 0).data, b.ensure(0, 0).data);
  const before = a.get(0, 128, 0);
  assert.equal(a.set(0, 128, 0, B.air), false);
  assert.equal(a.get(0, 128, 0), before);
  assert.deepEqual(a.exportEdits(), {});
  const round = restoreRealm(
    "Heaven test",
    "heaven",
    exportRealm({ world: a, entities: [], drops: [] }),
  );
  assert.deepEqual(round.world.ensure(0, 0).data, a.ensure(0, 0).data);
  const original = new World("Heaven test");
  original.set(2, 180, 2, B.diamond_block);
  assert.equal(original.get(2, 180, 2), B.diamond_block);
});
test("Jesus uses only original articulated pixel cuboids with nearest textures, and visual instances are realm isolated", () => {
  const restore = mockCanvas();
  try {
    const m = createJesus();
    let meshes = 0;
    m.traverse((o) => {
      if (o.isMesh) {
        meshes++;
        assert.ok(o.geometry.attributes.position.array.every(Number.isFinite));
        assert.equal(o.material.map.magFilter, T.NearestFilter);
      }
    });
    assert.ok(meshes > 30);
    const scene = new T.Scene(),
      v = new HeavenVisuals(scene),
      camera = new T.PerspectiveCamera(),
      g = game();
    g.heaven = { sky: { age: 4, yaw: 0 } };
    v.update(g, camera, 1);
    assert.equal(v.sky.visible, true);
    v.sky.traverse((o) => {
      if (o.isMesh) assert.equal(o.material.fog, false);
    });
    assert.equal(v.visitor.visible, false);
    g.dimension = "heaven";
    v.update(g, camera, 2);
    assert.equal(v.sky.visible, false);
    assert.equal(v.visitor.visible, true);
    g.active = false;
    v.update(g, camera, 3);
    assert.equal(v.visitor.visible, false);
  } finally {
    restore();
  }
});

test("private offline realms do not enter the multiplayer dimension whitelist; connected routing stays authoritative", () => {
  const g = {
    dimension: "heaven",
    multiplayer: {
      connected: false,
      sharedRealm: {
        contextFor() {
          throw Error("Unknown dimension.");
        },
      },
    },
  };
  assert.equal(multiplayerGame(g), g);
  const peer = {
    dimension: "overworld",
    multiplayer: {
      connected: true,
      sharedRealm: {
        contextFor: (dimension) => ({ dimension, authoritative: true }),
      },
    },
  };
  assert.deepEqual(multiplayerGame(peer), {
    dimension: "overworld",
    authoritative: true,
  });
});

test("Heaven drops remain collectible without duplication or metadata leakage; falls and full inventories keep items safe", () => {
  const g = {
    player: { ...HEAVEN_SPAWN },
    world: { solid: () => false },
    inventory: new Inventory(),
    drops: [
      {
        id: "diamond",
        count: 2,
        uid: "drop",
        x: 0.5,
        y: 129.5,
        z: 23.5,
        vy: 0,
        delay: 1,
      },
    ],
    ui: { updateHotbar() {} },
  };
  tickHeavenDrops(g, 0.1);
  assert.equal(g.inventory.slots[0].count, 2);
  assert.equal(g.inventory.slots[0].uid, undefined);
  assert.equal(g.drops.length, 0);
  tickHeavenDrops(g, 0.1);
  assert.equal(g.inventory.slots[0].count, 2);
  g.inventory.slots = Array.from({ length: 36 }, () => ({
    id: "stone",
    count: 64,
  }));
  g.drops = [{ id: "diamond", count: 3, x: 500, y: 10, z: 500, delay: 0 }];
  tickHeavenDrops(g, 0.1);
  assert.equal(g.drops.length, 1);
  assert.equal(g.drops[0].count, 3);
  assert.ok(g.drops[0].y > 128);
});
