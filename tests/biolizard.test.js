import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import {
  BIO,
  biolizardSession,
  stepBiolizard,
  latchedBiolizardInput,
  biolizardTargets,
  weakPoint,
  restoreBiolizardSession,
  hurtBiolizardPlayer,
} from "../src/biolizard-simulation.js";
import {
  ENCOUNTERS,
  encounterUnavailable,
  summonEncounter,
} from "../src/encounter-catalog.js";
import { biolizardBotInput } from "./helpers/biolizard-bot.js";
import { compatibleShadowGLB } from "../src/shadow-materials.js";
const tick = (s, input = {}, count = 1) => {
  for (let i = 0; i < count; i++) stepBiolizard(s, input, 1 / 60);
};
test("a jump tapped and released between frames is consumed once and held input never retriggers", () => {
  const s = biolizardSession();
  s.stage = "exposed";
  const presses = new Set(["jump"]);
  stepBiolizard(s, latchedBiolizardInput(s, { jump: false }, presses), 1 / 60);
  assert.ok(s.player.y > 0);
  assert.equal(presses.size, 0);
  tick(s, { jump: true }, 120);
  assert.equal(s.player.y, 0);
  presses.add("jump");
  stepBiolizard(s, latchedBiolizardInput(s, { jump: false }, presses), 1 / 60);
  assert.ok(s.player.y > 0);
});
function exposed() {
  const s = biolizardSession();
  Object.assign(s, { stage: "exposed", age: 0 });
  Object.assign(s.player, { x: 0, z: 23, y: 0.4, vy: 3, angle: 0, radius: 23 });
  return s;
}
test("the supplied Shadow GLB retains its original bytes, CC BY attribution, textures and skeleton", () => {
  const b = readFileSync(
    new URL("../public/models/shadow/shadow.glb", import.meta.url),
  );
  assert.equal(b.readUInt32LE(0), 0x46546c67);
  assert.equal(b.length, 9803056);
  assert.equal(
    createHash("sha256").update(b).digest("hex"),
    "9cf805c10e856166526c2f163a03b70b34cc93b8cb3c7e4a44f96bf832598357",
  );
  const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
  assert.equal(j.skins[0].joints.length, 189);
  assert.equal(j.images.length, 13);
  assert.match(j.asset.extras.license, /CC-BY-4/);
  assert.match(j.asset.extras.author, /Guilherme Navarro/);
});
test("a fresh visit introduces Shadow with six boss hits and isolated arena rings", () => {
  const s = biolizardSession();
  assert.equal(s.hp, 6);
  assert.equal(s.rings, 30);
  tick(s, {}, 212);
  assert.equal(s.stage, "chase");
  assert.ok(Math.abs(s.time - 212 / 60) < 1e-10);
  assert.equal(s.damage, 0);
});
test("legacy Shadow materials retain all diffuse maps, alpha, normals and the exact binary payload on modern Three", () => {
  const original = readFileSync(
      new URL("../public/models/shadow/shadow.glb", import.meta.url),
    ),
    converted = Buffer.from(compatibleShadowGLB(original));
  const read = (b) =>
      JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()),
    a = read(original),
    b = read(converted);
  assert.equal(b.materials.length, 12);
  assert.ok(!b.extensionsUsed.includes("KHR_materials_pbrSpecularGlossiness"));
  for (let i = 0; i < a.materials.length; i++) {
    assert.deepEqual(
      b.materials[i].pbrMetallicRoughness.baseColorTexture,
      a.materials[i].extensions.KHR_materials_pbrSpecularGlossiness
        .diffuseTexture,
    );
    assert.deepEqual(
      b.materials[i].normalTexture,
      a.materials[i].normalTexture,
    );
    assert.equal(b.materials[i].alphaMode, a.materials[i].alphaMode);
  }
  assert.deepEqual(
    converted.subarray(20 + converted.readUInt32LE(12)),
    original.subarray(20 + original.readUInt32LE(12)),
  );
});
test("a jump followed by homing grinds the exposed pipe, then a fresh attack damages the core once", () => {
  const s = exposed();
  assert.equal(biolizardTargets(s)[0].kind, "rail");
  tick(s, { attack: true });
  assert.equal(s.homing.to.kind, "rail");
  tick(s, {}, 86);
  assert.equal(s.rail, null);
  assert.ok(s.player.y > 8);
  assert.equal(s.hp, 6);
  assert.equal(biolizardTargets(s)[0].kind, "core");
  tick(s, { attack: true });
  tick(s, {}, 16);
  assert.equal(s.hp, 5);
  assert.equal(s.hits, 1);
  assert.equal(s.stage, "hit");
  assert.equal(s.rings, 30);
  assert.equal(s.projectiles.length, 0);
});
test("holding homing never automatically chains the pipe into a core hit", () => {
  const s = exposed();
  tick(s, { attack: true }, 160);
  assert.equal(s.hp, 6);
  assert.equal(s.hits, 0);
  assert.equal(s.homing, null);
});
test("a grounded player cannot skip directly to the life-support core", () => {
  const s = exposed();
  s.player.y = 0;
  s.player.vy = 0;
  assert.equal(biolizardTargets(s).length, 0);
  tick(s, { attack: true });
  assert.equal(s.homing, null);
  tick(s, { jump: true });
  assert.ok(s.player.y > 0);
  assert.equal(s.hp, 6);
});
test("later phases expose fresh pink targets, then low gravity at the final hit", () => {
  const s = biolizardSession();
  Object.assign(s, { hp: 3, stage: "barrage", age: 10, shot: 5 });
  tick(s);
  assert.equal(s.stage, "eggs");
  assert.equal(s.eggs.length, 18);
  assert.ok(s.eggs.every((e) => !e.used));
  Object.assign(s, { hp: 1, stage: "hit", age: 1.8 });
  tick(s);
  assert.equal(s.stage, "gravity");
  assert.ok(s.player.y >= 2.8);
  assert.ok(s.eggs.some((e) => e.y > 7));
});
test("six actual weak-point homing hits end the encounter and cannot duplicate damage", () => {
  const s = biolizardSession();
  for (let i = 0; i < 6; i++) {
    Object.assign(s, {
      stage: i < 3 ? "exposed" : i < 5 ? "eggs" : "gravity",
      age: 0,
      homing: null,
      rail: null,
      previous: {},
    });
    const target = weakPoint(s);
    Object.assign(s.player, {
      x: target.x,
      y: target.y + 0.5,
      z: target.z,
      angle: Math.PI,
      radius: 1,
      vy: 0,
    });
    tick(s, { attack: true });
    assert.equal(s.homing.to.kind, "core");
    tick(s, {}, 16);
    assert.equal(s.hp, 5 - i);
  }
  assert.equal(s.stage, "victory");
  assert.equal(s.hits, 6);
  const time = s.time;
  tick(s, { attack: true }, 180);
  assert.equal(s.hp, 0);
  assert.equal(s.hits, 6);
  assert.equal(s.time, time);
  assert.equal(s.returnReady, true);
});
test("ring damage scatters recoverable rings, grants invulnerability, and zero-ring damage defeats", () => {
  const s = biolizardSession();
  s.stage = "chase";
  assert.equal(hurtBiolizardPlayer(s, "tail"), true);
  assert.equal(s.rings, 0);
  assert.equal(s.scattered.length, 20);
  assert.equal(s.damage, 1);
  assert.equal(hurtBiolizardPlayer(s, "tail"), false);
  s.invulnerable = 0;
  assert.equal(hurtBiolizardPlayer(s, "energy"), true);
  assert.equal(s.stage, "defeat");
});
test("low energy can be jumped and high energy can be somersaulted", () => {
  function collision(y, playerY, slide) {
    const s = biolizardSession();
    s.stage = "exposed";
    s.player.y = playerY;
    s.projectiles = [{ x: 0, y, z: 28, vx: 0, vz: 0, age: 0 }];
    tick(s, { slide });
    return s.damage;
  }
  assert.equal(collision(0.6, 0, false), 1);
  assert.equal(collision(0.6, 2, false), 0);
  assert.equal(collision(1.9, 0, false), 1);
  assert.equal(collision(1.9, 0, true), 0);
});
test("save/resume preserves a partially completed homing attack and rejects corrupt positions", () => {
  const s = exposed();
  tick(s, { attack: true }, 4);
  const r = restoreBiolizardSession(JSON.parse(JSON.stringify(s)));
  assert.ok(r);
  assert.equal(r.homing.age, s.homing.age);
  tick(r, {}, 100);
  assert.equal(r.hp, 6);
  assert.equal(r.rail, null);
  for (const bad of [
    null,
    { ...s, schema: 2 },
    { ...s, hp: NaN },
    { ...s, player: { ...s.player, x: Infinity } },
    { ...s, eggs: [{ x: 0, y: "bad", z: 0 }] },
  ])
    assert.equal(restoreBiolizardSession(bad), null);
});
test("movement stays inside the ring, and a held jump cannot repeatedly launch", () => {
  const s = biolizardSession();
  s.stage = "exposed";
  tick(s, { y: -1, boost: true }, 90);
  assert.ok(s.player.radius <= BIO.outer);
  s.player.angle = 0.7;
  s.player.x = Math.sin(0.7) * s.player.radius;
  s.player.z = Math.cos(0.7) * s.player.radius;
  tick(s, { jump: true }, 120);
  assert.equal(s.player.y, 0);
  assert.equal(s.player.vy, 0);
});
test("the encounter catalog opens the anomaly and refuses overlapping or networked fights", () => {
  const entry = ENCOUNTERS.find((e) => e.id === "biolizard");
  assert.ok(entry);
  let summons = 0;
  const g = {
    active: true,
    dimension: "overworld",
    world: {},
    player: { health: 20 },
    giganto: {},
    biolizard: { summonRift: () => ++summons },
  };
  assert.equal(summonEncounter(g, "biolizard").ok, true);
  assert.equal(summons, 1);
  g.biolizard.active = true;
  assert.match(encounterUnavailable(g, entry), /current encounter/);
  g.biolizard.active = false;
  g.biolizard.collapse = {};
  assert.match(encounterUnavailable(g, entry), /let the rift close/);
  assert.equal(summonEncounter(g, "biolizard").ok, false);
  assert.equal(summons, 1);
  g.biolizard.collapse = null;
  g.multiplayer = { connected: true };
  assert.match(encounterUnavailable(g, entry), /singleplayer/);
});
test("normal movement, evasion and fresh homing inputs can complete every phase without state edits", () => {
  const s = biolizardSession(),
    seen = new Set();
  let previous = false;
  for (
    let i = 0;
    i < 60 * 180 && !["victory", "defeat"].includes(s.stage);
    i++
  ) {
    const input = biolizardBotInput(s, biolizardTargets(s), previous);
    previous = !!input.attack;
    stepBiolizard(s, input, 1 / 60);
    seen.add(s.stage);
  }
  assert.equal(s.stage, "victory");
  assert.equal(s.hits, 6);
  assert.ok(s.time > 90 && s.time < 180);
  for (const stage of [
    "chase",
    "barrage",
    "exposed",
    "eggs",
    "gravity",
    "hit",
    "victory",
  ])
    assert.ok(seen.has(stage), stage);
});
