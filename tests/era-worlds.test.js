import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import vm from "node:vm";
import * as THREE from "three";
import * as data from "../src/data.js";
import { World, index } from "../src/world.js";
import {
  exportRealm,
  restoreRealm,
  selectRealm,
  travel,
} from "../src/realms.js";
import { ERA_MOBS, ERA_BIOMES } from "../src/era-data.js";
import { citySites, cityBuildings } from "../src/era-world.js";
import { ruinedPortalSite, ruinedPortalLoot } from "../src/ruined-portals.js";
import { eraDimensionAllowed } from "../src/era-rules.js";
import { enterEnd, useEndItem } from "../src/end-runtime.js";
import { beginTitanTrial } from "../src/rift-trial.js";
import { Inventory, matchRecipe } from "../src/inventory.js";
import {
  useEditionWeapon,
  releaseEditionWeapon,
} from "../src/edition-combat.js";
import { embedArrow, restoreEmbeddedArrows, tickEmbeddedArrows } from "../src/embedded-arrows.js";
import {
  spawnEraPopulation,
  eraEntityLoot,
  tickEraFlier,
  filterEraEntities,
} from "../src/era-mobs.js";
import { createEntity } from "../src/simulation.js";
import { createMobModel } from "../src/models.js";
import { animateEraModel } from "../src/era-models.js";
import {
  createRangedWeapon,
  animateRangedWeapon,
} from "../src/ranged-weapon-models.js";
import { mockCanvas } from "./helpers/mock-canvas.js";
import { eraVoiceSamples, ERA_VOICE_PROFILES } from "../src/era-voices.js";
import { fingerprint } from "./helpers/content-fingerprint.js";
import {
  eraBaseline,
  withoutEraData,
  eraAuthorized,
} from "./helpers/era-preservation.js";
import workerSource from "../src/worker-code.js";
const {
  B,
  BLOCKS,
  ITEMS,
  CREATIVE_ITEMS,
  RECIPES,
  SMELTS,
  FUELS,
  GENERATION_VERSION,
  SEA,
  makeStack,
} = data;
const world = (era) =>
  new World("Era expedition", {}, "overworld", GENERATION_VERSION, era);
function findCity(w) {
  for (let z = -4; z <= 4; z++)
    for (let x = -4; x <= 4; x++) {
      const s = citySites(w, x * 192 + 96, z * 192 + 96)[0];
      if (s && cityBuildings(w, s).length) return s;
    }
  throw Error("No city");
}
function findRuin(w) {
  for (let z = -12; z <= 12; z++)
    for (let x = -12; x <= 12; x++) {
      const s = ruinedPortalSite(w, x, z);
      if (s) return s;
    }
  throw Error("No ruin");
}
function fixture(era = "present") {
  const w = world(era);
  return {
    world: w,
    dimension: "overworld",
    realms: {},
    entities: [],
    drops: [],
    mode: "survival",
    difficulty: "normal",
    tickCount: 120,
    elapsed: 5,
    time: 6000,
    player: {
      x: 0,
      y: w.terrain(0, 0).h + 1,
      z: 0,
      health: 20,
      yaw: 0,
      pitch: 0,
    },
    inventory: new Inventory(),
    audio: { voice() {}, tone() {} },
    renderer: { action() {} },
    ui: { toast() {}, updateHotbar() {} },
  };
}
test("all pre-era blocks, items, recipes, Creative indices, stats and exported rules retain their 2.33 fingerprints", () => {
  for (const [k, hash] of Object.entries(eraBaseline.hashes))
    assert.equal(fingerprint(withoutEraData(k, data[k])), hash, k);
  assert.equal(new Set(CREATIVE_ITEMS).size, CREATIVE_ITEMS.length);
  assert.equal(B.prehistoric_turf, 2639);
  assert.equal(B.scrap_heap, 2660);
  for (const b of BLOCKS.filter((b) => b.eraContent))
    assert.ok(b.artTile + 2 < data.ATLAS_COLS * data.ATLAS_ROWS);
});
test("era changes preserve original media and pure boss rules byte for byte", () => {
  const base = JSON.parse(
    readFileSync(
      new URL("../reference/era-assets-preserved-2.33.0.json", import.meta.url),
    ),
  );
  let count = 0;
  for (const [n, h] of Object.entries(base)) {
    if (eraAuthorized.has(n)) continue;
    assert.equal(
      createHash("sha256")
        .update(readFileSync(new URL("../" + n, import.meta.url)))
        .digest("hex"),
      h,
      n,
    );
    count++;
  }
  assert.ok(count > 300);
});
test("past and future keep present elevations and coastlines while mapping all new biomes", () => {
  const present = world("present"),
    past = world("past"),
    future = world("future"),
    seen = new Set();
  for (let z = -1600; z <= 1600; z += 64)
    for (let x = -1600; x <= 1600; x += 64) {
      const a = present.terrain(x, z),
        b = past.terrain(x, z),
        c = future.terrain(x, z);
      assert.equal(b.h, a.h);
      assert.equal(c.h, a.h);
      assert.equal(b.h <= SEA, a.h <= SEA);
      assert.ok(ERA_BIOMES[b.biome]);
      assert.ok(ERA_BIOMES[c.biome]);
      seen.add(b.biome);
      seen.add(c.biome);
    }
  assert.ok(seen.size >= 8, [...seen].join(","));
});
test("era chunks are deterministic across loading order and saved edits override natural generation", () => {
  for (const era of ["past", "future"]) {
    const a = world(era),
      b = world(era);
    a.ensure(0, 0);
    a.ensure(1, 0);
    b.ensure(1, 0);
    b.ensure(0, 0);
    assert.deepEqual(a.chunks.get("0,0").data, b.chunks.get("0,0").data);
    assert.deepEqual(a.chunks.get("1,0").data, b.chunks.get("1,0").data);
    const y = a.terrain(3, 3).h;
    a.set(3, y, 3, B.gold_block);
    a.set(4, y + 1, 3, B.air);
    const state = restoreRealm(
      a.seed,
      "overworld",
      exportRealm({ world: a, entities: [], drops: [] }),
    );
    assert.equal(state.world.era, era);
    assert.equal(state.world.get(3, y, 3), B.gold_block);
    assert.equal(state.world.get(4, y + 1, 3), B.air);
    const ids = new Set(
      [...b.chunks.values()].flatMap((c) => [...new Set(c.data)]),
    );
    assert.ok(ids.has(era === "past" ? B.cycad_log : B.chrome_ore));
  }
});
test("cyberpunk cities have accessible doors, stair headroom, neon roofs, circuits and persistent small loot", () => {
  const w = world("future"),
    s = findCity(w),
    b = cityBuildings(w, s)[0];
  assert.equal(w.get(b.x, b.y + 1, b.z), B.neon_glass);
  assert.equal(w.get(b.x, b.y + 4, b.z), b.neon);
  for (let dy = 1; dy < 4; dy++)
    assert.equal(w.get(b.x + 4, b.y + dy, b.z + b.d - 1), B.air);
  for (let step = 0; step < 6; step++) {
    const z = b.z + 1 + step,
      y = b.y + step;
    assert.ok(w.solid(b.x + 1, y, z), "step " + step);
    assert.equal(w.get(b.x + 1, y + 1, z), B.air);
    assert.equal(w.get(b.x + 1, y + 2, z), B.air);
  }
  const k = `${b.x + 4},${b.y + 1},${b.z + 3}`;
  assert.equal(w.get(b.x + 4, b.y + 1, b.z + 3), B.chest);
  assert.ok(w.containers[k].slots.filter(Boolean).length <= 2);
  w.containers[k].slots.fill(null);
  w.chunks.clear();
  w.ensure(Math.floor((b.x + 4) / 16), Math.floor((b.z + 3) / 16));
  assert.ok(w.containers[k].slots.every((s) => !s));
  w.set(b.x + 4, b.y + 1, b.z + 3, B.air);
  delete w.containers[k];
  const r = restoreRealm(
    w.seed,
    "overworld",
    exportRealm({ world: w, entities: [], drops: [] }),
  ).world;
  assert.equal(r.get(b.x + 4, b.y + 1, b.z + 3), B.air);
  assert.equal(r.containers[k], undefined);
});
test("ruined portals are incomplete, seeded, present-only and have modest valid obsidian/gold loot", () => {
  const w = world("present"),
    s = findRuin(w),
    k = `${s.x + 3},${s.y},${s.z + 2}`;
  assert.deepEqual(s, findRuin(world("present")));
  assert.equal(w.get(s.x + 3, s.y, s.z + 2), B.chest);
  assert.equal(w.get(s.x, s.y + 4, s.z), B.air);
  assert.ok(w.ruinedPortals[s.id]);
  const loot = w.containers[k].slots.filter(Boolean);
  assert.equal(loot.length, 3);
  assert.ok(loot[0].count >= 1 && loot[0].count <= 3);
  assert.equal(loot[0].id, "obsidian");
  for (const i of loot.slice(1)) {
    assert.ok(ITEMS[i.id]);
    assert.match(i.id, /^(golden_|gold_ingot)/);
    assert.ok(i.count <= 2);
  }
  for (const era of ["past", "future"])
    assert.equal(ruinedPortalSite(world(era), s.rx, s.rz), null);
});
test("ruin loot never refills after emptying, mining, regeneration or realm reload", () => {
  const w = world("present"),
    s = findRuin(w),
    k = `${s.x + 3},${s.y},${s.z + 2}`;
  w.get(s.x + 3, s.y, s.z + 2);
  w.containers[k].slots.fill(null);
  let r = restoreRealm(
    w.seed,
    "overworld",
    exportRealm({ world: w, entities: [], drops: [] }),
  ).world;
  r.get(s.x + 3, s.y, s.z + 2);
  assert.ok(r.containers[k].slots.every((i) => !i));
  r.set(s.x + 3, s.y, s.z + 2, B.air);
  delete r.containers[k];
  r = restoreRealm(
    r.seed,
    "overworld",
    exportRealm({ world: r, entities: [], drops: [] }),
  ).world;
  assert.equal(r.get(s.x + 3, s.y, s.z + 2), B.air);
  assert.equal(r.containers[k], undefined);
});
test("new ruins avoid existing builds and protected areas", () => {
  const w = world("present"),
    s = findRuin(w),
    edits = { [`${s.x},${s.y + 1},${s.z}`]: B.gold_block };
  const built = new World(w.seed, edits);
  assert.equal(built.get(s.x, s.y + 1, s.z), B.gold_block);
  assert.equal(built.get(s.x + 3, s.y, s.z + 2) === B.chest, false);
  assert.equal(built.ruinedPortals[s.id], undefined);
  const protectedWorld = world("present");
  protectedWorld.protectedAreas = [{ x: s.x, z: s.z, radius: 20 }];
  protectedWorld.ensure(Math.floor(s.x / 16), Math.floor(s.z / 16));
  assert.equal(protectedWorld.ruinedPortals[s.id], undefined);
});
test("all direct Nether/End entries are gated before mutations or Eye consumption; present remains allowed", () => {
  for (const era of ["past", "future"]) {
    const g = fixture(era),
      w = g.world;
    g.inventory.slots[0] = makeStack("ender_eye", 3);
    g.target = { id: B.end_portal_frame, x: 3, y: 90, z: 3 };
    assert.equal(selectRealm(g, "end"), false);
    assert.equal(selectRealm(g, "cinderwild"), false);
    assert.equal(travel(g, { x: 0, y: 90, z: 0, axis: "x" }), false);
    assert.equal(enterEnd(g), false);
    assert.equal(beginTitanTrial(g, createEntity, { summoned: true }), false);
    assert.equal(useEndItem(g), true);
    assert.equal(g.inventory.held.count, 3);
    assert.equal(g.world, w);
    assert.deepEqual(g.realms, {});
    assert.equal(eraDimensionAllowed(g, "overworld"), true);
  }
  const g = fixture();
  assert.equal(eraDimensionAllowed(g, "end"), true);
  assert.equal(eraDimensionAllowed(g, "cinderwild"), true);
});
test("chrome equipment is craftable, smeltable and uses actual bow draw, ammo, damage and durability", () => {
  assert.equal(SMELTS.raw_chrome, "chrome_ingot");
  assert.ok(FUELS.cycad_log > 0);
  assert.equal(SMELTS.cycad_log, "charcoal");
  for (const id of ["stick", "crafting_table", "chest", "wooden_pickaxe"])
    assert.ok(
      RECIPES.some((r) => r.id.startsWith("cycad_") && r.result === id),
      id,
    );
  for (const r of RECIPES.filter((r) =>
    [
      "chrome_sword",
      "chrome_spear",
      "chrome_pickaxe",
      "chrome_bow",
      "chrome_arrow",
      "cycad_planks",
    ].includes(r.result),
  )) {
    const grid = Array(9).fill(null);
    r.pattern.forEach((row, z) =>
      [...row].forEach((c, x) => {
        if (c !== " ") grid[z * 3 + x] = makeStack(r.key[c]);
      }),
    );
    assert.equal(matchRecipe(grid, 3)?.result, r.result, r.id);
  }
  const g = fixture("future");
  g.inventory.slots[0] = makeStack("chrome_bow");
  g.inventory.slots[1] = makeStack("chrome_arrow", 2);
  const durability = g.inventory.held.durability;
  assert.equal(useEditionWeapon(g), true);
  g.elapsed += 1.1;
  assert.equal(releaseEditionWeapon(g), true);
  assert.equal(g.inventory.slots[1].count, 1);
  assert.equal(g.inventory.held.durability, durability - 1);
  assert.equal(g.hostileProjectiles[0].ammo, "chrome_arrow");
  assert.equal(g.hostileProjectiles[0].damage, 9);
  assert.ok(Math.abs(g.hostileProjectiles[0].vz) > 3);
});
test("chrome bow has four rendered draw stages and a nocked 3D arrow", () => {
  const m = createRangedWeapon("chrome_bow");
  assert.ok(m);
  m.userData.item = "chrome_bow";
  animateRangedWeapon(
    m,
    { editionDraw: { id: "chrome_bow", start: 0 } },
    1,
    makeStack("chrome_bow"),
  );
  assert.equal(m.userData.drawStage, 3);
  assert.equal(m.userData.drawMeshes.length, 4);
  assert.ok(m.userData.nockedArrow.visible);
  assert.equal(m.userData.drawMeshes.filter((m) => m.visible).length, 1);
});
test("era spawns obey population caps, peaceful mode, collisions and preserve pets while replacing ordinary wildlife", () => {
  for (const era of ["past", "future"]) {
    const g = fixture(era);
    let x = 0,
      z = 0;
    while (g.world.terrain(x, z).h <= SEA + 3) {
      x += 32;
      z += 16;
    }
    Object.assign(g.player, { x, z, y: g.world.terrain(x, z).h + 1 });
    assert.ok(spawnEraPopulation(g, createEntity, { initial: true }) > 0);
    assert.ok(g.entities.every((e) => ERA_MOBS[e.type].era === era));
    for (let i = 0; i < 10; i++)
      spawnEraPopulation(g, createEntity, { initial: true });
    assert.ok(g.entities.length <= 32);
    const n = g.entities.length;
    g.difficulty = "peaceful";
    assert.equal(
      spawnEraPopulation(g, createEntity, { initial: true, hostile: true }),
      0,
    );
    assert.equal(g.entities.length, n);
    const pet = { type: "wolf", owner: "p" },
      e = g.entities[0];
    assert.deepEqual(filterEraEntities([{ type: "cow" }, pet, e], era), [
      pet,
      e,
    ]);
  }
});
test("era creature drops are appropriate and awarded once, including deaths in later ticks", () => {
  for (const [type, info] of Object.entries(ERA_MOBS)) {
    const drops = [],
      e = { type, age: 100, x: 0, y: 80, z: 0 };
    eraEntityLoot({}, e, (_, s) => drops.push(s));
    const first = drops.length;
    eraEntityLoot({}, e, (_, s) => drops.push(s));
    assert.equal(drops.length, first);
    assert.ok(first > 0);
    if (info.era === "future")
      assert.ok(
        drops.every((s) => ["chrome_scrap", "circuit_board"].includes(s.id)),
      );
  }
});
test("friendly prehistoric/maintenance fliers do not inherit fireballs; security drones use energy pulses", () => {
  for (const type of ["pteranodon", "maintenance_drone", "security_drone"]) {
    const g = fixture(ERA_MOBS[type].era);
    g.world.terrain = () => ({ h: 70 });
    g.world.skyHeight = () => 70;
    g.world.solid = () => false;
    g.world.get = () => B.air;
    const e = { type, id: type, x: 0, y: 74, z: 0, age: 1, vx: 0, vz: 0 };
    Object.assign(g.player, { x: 8, y: 74, z: 0 });
    assert.equal(tickEraFlier(g, e), true);
    if (type === "security_drone") {
      assert.equal(g.hostileProjectiles.length, 1);
      assert.equal(g.hostileProjectiles[0].arcane, true);
    } else assert.equal(g.hostileProjectiles, undefined);
  }
});
test("all era models have finite articulated meshes and animation stays bounded over repeated frames", () => {
  const done = mockCanvas();
  try {
    for (const [type, info] of Object.entries(ERA_MOBS)) {
      const e = {
        type,
        x: 0,
        y: 0,
        z: 0,
        hp: info.health,
        vx: 1,
        vz: 0,
        age: 1,
      };
      const m = createMobModel(e);
      assert.equal(m.userData.eraStyle, info.name);
      for (let i = 0; i < 600; i++) animateEraModel(m, e, i / 30, 1 / 30, true);
      m.updateMatrixWorld(true);
      m.traverse((n) =>
        assert.ok(n.matrixWorld.elements.every(Number.isFinite), type),
      );
      const bounds = new THREE.Box3().setFromObject(m),
        size = bounds.getSize(new THREE.Vector3());
      assert.ok(
        size.y > (info.flying ? 0.25 : 0.5) && size.y < 6,
        type + ": " + size.y,
      );
      const r = m.userData.eraRig;
      if (r.body)
        assert.ok(Math.abs(r.body.position.y - r.body.userData.restY) < 0.03);
      if (info.flying) assert.equal(m.userData.flying, true);
    }
  } finally {
    done();
  }
});
test("new creature voices have finite full-rate PCM, silent edges and distinct event articulations", () => {
  const seen = new Set();
  for (const type of Object.keys(ERA_VOICE_PROFILES))
    for (const kind of ["idle", "attack", "hurt", "death"]) {
      const a = eraVoiceSamples(type, 48000, 0, kind);
      assert.equal(a[0], 0);
      assert.equal(a.at(-1), 0);
      assert.ok(a.every((n) => Number.isFinite(n) && Math.abs(n) < 0.65));
      seen.add(a.length + ":" + a.slice(500, 600).join(","));
    }
  assert.equal(seen.size, 16);
});
test("worker reuse cannot mix eras and transfers ruin markers without refilling game containers", () => {
  let result;
  const context = vm.createContext({
    console,
    self: { postMessage: (d) => (result = d) },
  });
  vm.runInContext(workerSource, context);
  const job = {
    seed: "Era expedition",
    dimension: "overworld",
    generationVersion: GENERATION_VERSION,
    surfaceOnly: false,
    horizon: false,
    revision: 0,
    epoch: 1,
    edits: {},
    ambientOcclusion: true,
    texturePack: "renewed",
    cx: 0,
    cz: 0,
    key: "0,0",
  };
  for (const era of ["past", "future", "present"]) {
    context.self.onmessage({ data: { ...job, era } });
    assert.equal(result.error, undefined);
    assert.equal(result.generated.era, era);
    const w = world(era);
    assert.deepEqual(
      structuredClone(result.generated.data),
      w.ensure(0, 0).data,
    );
    const other = world(era === "past" ? "future" : "past");
    assert.equal(
      other.adoptGeneratedChunk(structuredClone(result.generated)),
      false,
    );
  }
  const w = world("present"),
    s = findRuin(w),
    cx = Math.floor(s.x / 16),
    cz = Math.floor(s.z / 16);
  context.self.onmessage({
    data: { ...job, era: "present", cx, cz, key: `${cx},${cz}` },
  });
  assert.equal(result.error, undefined);
  const payload = structuredClone(result.generated);
  assert.ok(payload.meta.ruinedPortals[s.id]);
  assert.equal(w.adoptGeneratedChunk(payload), true);
  const k = `${s.x + 3},${s.y},${s.z + 2}`;
  assert.ok(w.containers[k]);
  w.containers[k].slots.fill(null);
  assert.equal(w.adoptGeneratedChunk(payload), false);
  assert.ok(w.containers[k].slots.every((i) => !i));
});

test("embedded chrome arrows preserve their ammunition through save and pickup", () => {
  const g = fixture("future");
  g.world.set(0, 200, -2, B.stone);
  const q = {
    id: "chrome-proof",
    vx: 0,
    vy: 0,
    vz: -3,
    playerArrow: true,
    recoverable: true,
    ammo: "chrome_arrow",
    damage: 9,
  };
  embedArrow(
    g,
    q,
    { x: 0, y: 200, z: -2, id: B.stone, distance: 1.5 },
    { x: 0, y: 200.5, z: 0 },
    3,
  );
  g.world.embeddedArrows = restoreEmbeddedArrows(g.world.embeddedArrows);
  assert.equal(g.world.embeddedArrows[0].ammo, "chrome_arrow");
  Object.assign(g.player, { x: 0, y: 200, z: -1.23 });
  for (let i = 0; i < 8; i++) tickEmbeddedArrows(g);
  assert.equal(
    g.inventory.slots.find((s) => s?.id === "chrome_arrow").count,
    1,
  );
  assert.equal(g.world.embeddedArrows.length, 0);
});

test("legacy past/future saves retain every archived Nether and End creature",()=>{
 const creatures=[{type:"enderman",hp:40},{type:"dragoon",hp:180},{type:"cinder_wraith",hp:12}];
 for(const era of["past","future"])for(const dimension of["end","cinderwild"])assert.equal(filterEraEntities(creatures,era,dimension),creatures);
 assert.deepEqual(filterEraEntities(creatures,"future","overworld"),[]);
});
