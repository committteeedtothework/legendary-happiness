import test from "node:test";
import assert from "node:assert/strict";
import {
  ENCOUNTERS,
  endEncounter,
  encounterEndUnavailable,
  summonEncounter,
} from "../src/encounter-catalog.js";
import { ENCOUNTER_ENDINGS, resumeGuardSite } from "../src/encounter-end.js";
import { World } from "../src/world.js";
import { Inventory } from "../src/inventory.js";
import { createPlayer } from "../src/physics.js";
import { createEntity } from "../src/simulation.js";
import { beginInvasion, INVASION, tickInvasion } from "../src/invasion.js";
import { beginTitanTrial, activeTrial } from "../src/rift-trial.js";
import { endState, tickEndWorld } from "../src/end-runtime.js";
const game = (dimension = "overworld") => ({
  active: true,
  dimension,
  world: new World("End Encounter", {}, dimension),
  mode: "creative",
  difficulty: "peaceful",
  tickCount: 3000,
  player: { x: 0.5, y: 130, z: 0.5, health: 20, xp: 17 },
  inventory: new Inventory(),
  entities: [],
  drops: [],
  hostileProjectiles: [],
  save: async () => {},
  resetControls() {},
  renderer: { setWorld() {}, loadAround() {}, incursionVisual: { clear() {} } },
  ui: { toast() {}, announce() {} },
  audio: { tone() {}, world() {} },
});
const entry = (id) => ENCOUNTERS.find((e) => e.id === id);
test("every existing encounter has shared active/end hooks and inactive, guest and transition guards", async () => {
  assert.equal(ENCOUNTERS.length, Object.keys(ENCOUNTER_ENDINGS).length);
  for (const e of ENCOUNTERS) {
    assert.equal(typeof e.isActive, "function", e.id);
    assert.equal(typeof e.end, "function", e.id);
    assert.ok(ENCOUNTER_ENDINGS[e.id]);
    assert.ok(encounterEndUnavailable(game(), e));
  }
  const g = game();
  assert.equal((await endEncounter(g, "missing")).ok, false);
  g.entities = [{ id: "watcher", type: "watcher", hp: 40 }];
  g.multiplayer = { isGuest: true };
  assert.match(encounterEndUnavailable(g, entry("watcher")), /host/);
  assert.equal((await endEncounter(g, "watcher")).ok, false);
  assert.equal(g.entities.length, 1);
  g.multiplayer = null;
  g.biolizard = { pending: true };
  assert.match(encounterEndUnavailable(g, entry("watcher")), /transition/);
});
test("ending a Watcher removes only its actors/projectiles, without drops, XP or instant natural respawn", async () => {
  const g = game();
  g.entities = [
    { id: "w", type: "watcher", hp: 40 },
    { id: "cow", type: "cow", hp: 10 },
  ];
  g.hostileProjectiles = [{ owner: "w" }, { owner: "cow" }];
  const r = await endEncounter(g, "watcher");
  assert.equal(r.ok, true);
  assert.deepEqual(
    g.entities.map((e) => e.id),
    ["cow"],
  );
  assert.deepEqual(g.hostileProjectiles, [{ owner: "cow" }]);
  assert.equal(g.player.xp, 17);
  assert.deepEqual(g.drops, []);
  assert.equal(g.world.settlements["cave-watcher"].nextCheck, 4200);
});
test("ending Lord Verity clears matching local, peer and saved dance locks and audio while retaining best scores", async () => {
  const g = game(),
    id = "verity:1";
  g.player.verityDance = { id };
  g.player.verityBest = 90;
  const peer = { player: { verityDance: { id } } },
    saved = { player: { verityDance: { id } } };
  g.multiplayer = { peers: new Map([["p", peer]]), savedPlayers: { p: saved } };
  g.world.settlements["lord-verity"] = { visits: 4, active: { id }, next: 0 };
  let cleared = 0;
  g.verity = {
    clear() {
      cleared++;
    },
  };
  assert.equal((await endEncounter(g, "lord-verity")).ok, true);
  assert.equal(g.player.verityDance, undefined);
  assert.equal(peer.player.verityDance, undefined);
  assert.equal(saved.player.verityDance, undefined);
  assert.equal(g.player.verityBest, 90);
  assert.equal(g.world.settlements["lord-verity"].visits, 4);
  assert.equal(cleared, 1);
  assert.equal(g.inventory.slots.filter(Boolean).length, 0);
});
test("summoned Titan and Biolizard portals can be dismissed independently, preserving ledgers and configuration", async () => {
  const g = game(),
    mk = (id) => ({
      portal: { id, cell: id },
      used: [],
      ledger: ["earned"],
      config: { cooldown: 10, enabled: false },
    });
  g.giganto = { record: mk("g"), wyvern: { record: mk("w") } };
  assert.equal((await endEncounter(g, "giganto")).ok, true);
  assert.equal(g.giganto.record.portal, null);
  assert.equal(g.giganto.wyvern.record.portal.id, "w");
  assert.deepEqual(g.giganto.record.ledger, ["earned"]);
  assert.equal(g.giganto.record.config.enabled, false);
  await endEncounter(g, "wyvern");
  assert.equal(g.giganto.wyvern.record.portal, null);
  g.biolizard = {
    record: { rift: { x: 1, y: 2, z: 3 }, completed: 3, best: 42 },
  };
  assert.equal((await endEncounter(g, "biolizard")).ok, true);
  assert.equal(g.biolizard.record.rift, null);
  assert.equal(g.biolizard.record.completed, 3);
  assert.equal(g.biolizard.record.best, 42);
});
test("active arenas use their existing return paths, including a participant leaving their own Titan battle", async () => {
  const g = game();
  let exits = 0;
  g.multiplayer = { isGuest: true };
  g.giganto = {
    active: true,
    record: {},
    session: { titan: "wyvern" },
    async exit(options) {
      assert.equal(options.force, true);
      exits++;
      this.active = false;
      return true;
    },
  };
  assert.equal((await endEncounter(g, "wyvern")).ok, true);
  assert.equal(exits, 1);
  g.multiplayer = null;
  let finished = 0;
  g.biolizard = {
    active: true,
    record: {},
    async finish() {
      finished++;
      this.active = false;
      return true;
    },
  };
  assert.equal((await endEncounter(g, "biolizard")).ok, true);
  assert.equal(finished, 1);
});
test("guard sites pause without advancing defeat or loot records and explicitly resume only unfinished guards", async () => {
  const g = game();
  g.world.settlements["devin-temple"] = {
    created: [0, 1, 2],
    defeated: [0],
    attuned: false,
  };
  g.entities = [
    { id: "guard", encounter: "devin-temple", hp: 90 },
    { id: "pet", type: "cow", hp: 10 },
  ];
  assert.equal((await endEncounter(g, "devin-temple")).ok, true);
  const s = g.world.settlements["devin-temple"];
  assert.equal(s.encounterPaused, true);
  assert.deepEqual(s.defeated, [0]);
  assert.equal(s.attuned, false);
  assert.equal(g.entities[0].id, "pet");
  resumeGuardSite(g, "devin-temple");
  assert.equal(s.encounterPaused, false);
  assert.deepEqual(s.created, [0]);
  const n = game("cinderwild");
  n.world.settlements["infernal:1"] = {
    created: [0, 1],
    defeated: [0],
    site: { kind: "citadel", x: 3, z: 3 },
  };
  n.entities = [{ id: "i", encounter: "infernal:1", hp: 40 }];
  assert.equal((await endEncounter(n, "citadel")).ok, true);
  assert.equal(n.world.settlements["infernal:1"].encounterPaused, true);
  assert.deepEqual(n.world.settlements["infernal:1"].defeated, [0]);
});
test("incursion cancellation halts hazards and resumes the same shrine and remaining defenders without claiming loot", async () => {
  const g = game();
  g.world.settlements[INVASION] = {
    x: 30,
    y: 80,
    z: 30,
    phase: "battle",
    age: 180,
    opened: true,
    created: [0, 1, 2, 3],
    defeated: [1],
    grab: { age: 1 },
  };
  g.player.riftGrip = {};
  g.entities = [{ id: "enemy", encounter: INVASION, hp: 20 }];
  g.hostileProjectiles = [{ orbBullet: true }];
  await endEncounter(g, "incursion");
  const s = g.world.settlements[INVASION];
  assert.equal(s.phase, "ended");
  assert.equal(s.grab, undefined);
  assert.equal(g.player.riftGrip, undefined);
  assert.deepEqual(s.defeated, [1]);
  assert.deepEqual(g.hostileProjectiles, []);
  tickInvasion(g, () => {
    throw Error("Ended incursion respawned");
  });
  assert.equal(s.phase, "ended");
  assert.equal(summonEncounter(g, "incursion").ok, true);
  assert.equal(s.phase, "battle");
  assert.deepEqual(s.created, [1]);
  assert.equal(s.x, 30);
});
test("ending DRAGOON does not award a victory, generate a trophy or reopen the boss automatically", async () => {
  const g = game("end");
  g.player = createPlayer({ x: 90, y: 70, z: 0 });
  const s = endState(g.world);
  g.entities = [
    { id: "dragoon", type: "dragoon", hp: 100 },
    { id: "crystal", type: "end_crystal", hp: 5 },
  ];
  s.orbs = [{ kind: "breath" }, { kind: "pearl" }];
  s.clouds = [{ x: 1, y: 1, z: 1, radius: 2 }];
  assert.equal((await endEncounter(g, "dragoon")).ok, true);
  assert.equal(s.defeated, false);
  assert.equal(s.kills, 0);
  assert.equal(s.encounterPaused, true);
  assert.deepEqual(s.orbs, [{ kind: "pearl" }]);
  assert.deepEqual(s.clouds, []);
  g.rules = { doMobSpawning: false };
  tickEndWorld(g, {
    createEntity,
    damageEntity() {},
    dropItem() {
      throw Error("Unwon dragon rewarded loot");
    },
  });
  assert.equal(
    g.entities.some((e) => e.type === "dragoon"),
    false,
  );
  assert.equal(g.player.xp, 0);
});
test("ending an End City preserves guard health and defeated/loot ledgers and leaves other cities alone", async () => {
  const g = game("end");
  g.world.endgame = { cityDefeated: ["earned"], cityHealth: {} };
  g.entities = [
    { id: "s1", city: "city:1", type: "shulker", x: 3, z: 3, hp: 12, age: 8 },
    { id: "s2", city: "city:2", type: "shulker", x: 200, z: 200, hp: 30 },
  ];
  g.world.endgame.orbs = [
    { id: "shell:s1:1", kind: "shulker" },
    { id: "shell:s2:1", kind: "shulker" },
  ];
  await endEncounter(g, "end-city");
  assert.deepEqual(
    g.entities.map((e) => e.id),
    ["s2"],
  );
  assert.deepEqual(g.world.endgame.cityHealth.s1, { hp: 12, age: 8 });
  assert.deepEqual(g.world.endgame.cityDefeated, ["earned"]);
  assert.equal(g.world.endgame.cityPaused["city:1"], true);
  assert.equal(g.world.endgame.orbs[0].id, "shell:s2:1");
});
test("ending a Palm turns only that site into a harmless ruin without rolling fate or losing existing Stand progress", async () => {
  const g = game();
  g.world.palm = {
    revision: 0,
    sites: [{ id: "palm", x: 0, y: 80, z: 0, phase: "active" }],
  };
  g.player.standData = {
    id: "tusk",
    xp: 12,
    trial: { site: "palm", phase: "trial" },
  };
  await endEncounter(g, "devils-palm");
  assert.equal(g.world.palm.sites[0].phase, "ruin");
  assert.equal(g.player.standData.trial, null);
  assert.equal(g.player.standData.id, "tusk");
  assert.equal(g.player.standData.xp, 12);
  assert.deepEqual(g.drops, []);
  assert.equal(g.world.palm.nextSearch, 4200);
});
test("cancelled Mad Titan trials return safely, remove the boss and can resume without refilling recovery supplies", async () => {
  const g = game();
  g.player = createPlayer(g.world.findSpawn());
  g.spawn = { ...g.player };
  assert.equal(beginInvasion(g, { x: 80, y: 90, z: 80 }), true);
  assert.equal(beginTitanTrial(g, createEntity, { summoned: true }), true);
  const t = activeTrial(g),
    cw = g.world,
    containers = JSON.stringify(cw.containers),
    arena = { ...t.arena };
  assert.equal((await endEncounter(g, "mad-titan")).ok, true);
  assert.equal(g.dimension, "overworld");
  assert.equal(t.phase, "cancelled");
  assert.equal(
    g.realms.cinderwild.entities.some((e) => e.id === t.bossId),
    false,
  );
  assert.equal(g.player.xp, 0);
  assert.equal(beginTitanTrial(g, createEntity, { summoned: true }), true);
  assert.deepEqual(activeTrial(g).arena, arena);
  assert.equal(JSON.stringify(g.world.containers), containers);
});
test("save failures are reported honestly and ending never mutates an unrelated encounter or grants a reward", async () => {
  const g = game();
  g.entities = [{ id: "w", type: "watcher", hp: 40 }];
  g.save = async () => {
    throw Error("disk full");
  };
  const r = await endEncounter(g, "watcher");
  assert.equal(r.ok, true);
  assert.equal(r.saved, false);
  assert.match(r.message, /Save World/);
  assert.deepEqual(g.drops, []);
  assert.equal(g.player.xp, 17);
});
