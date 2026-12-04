import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { AnimationMixer, Box3, Matrix4, Vector3 } from "three";
import { fixture } from "./multiplayer-fixture.js";
import {
  VERITY,
  VERITY_DURATION,
  VERITY_KEYS,
  nextVerityBeat,
  verityNoteIndex,
  verityInputTime,
  verityHitBeat,
  verityStickStep,
  verityBeat,
  verityBeatCount,
  verityDanceDuration,
  cleanDanceVisual,
  verityRecord,
  summonVerity,
  tickVerity,
  scoreVerityStep,
  danceLocked,
  findVeritySpot,
} from "../src/verity-simulation.js";
import { updatePlayer } from "../src/physics.js";
import { damagePeer } from "../src/coop-survival.js";
import { Inventory } from "../src/inventory.js";
import { B } from "../src/data.js";
import { exportRealm, realmState, restoreRealm } from "../src/realms.js";

function setup() {
  const f = fixture(),
    g = f.game;
  g.world.tick = 0;
  g.rules = { doMobSpawning: true };
  g.player.onGround = true;
  g.sprintInput = { latched: false, reset() {}, stop() {} };
  g.inputKeys = () => new Set();
  g.audio = { tone() {} };
  g.settings.renderDistance = 2;
  g.verity = { active: false };
  return f;
}
test("Lord Verity uses a real skinned GLB, distinct materials and stable named in-place actions", async () => {
  const raw = readFileSync(
    new URL("../public/models/verity/lord-verity.glb", import.meta.url),
  );
  assert.equal(raw.subarray(0, 4).toString(), "glTF");
  const asset = await new GLTFLoader().parseAsync(
    raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength),
    "",
  );
  assert.deepEqual(
    asset.animations.map((c) => c.name),
    ["Idle", "VerityDance", "Bow"],
  );
  const meshes = [];
  asset.scene.traverse((o) => {
    if (o.isSkinnedMesh) meshes.push(o);
  });
  assert.ok(meshes.length >= 4);
  assert.equal(meshes[0].skeleton.bones.length, 20);
  const materials = new Set(meshes.map((m) => m.material.name));
  assert.ok(materials.has("Ochre skin") && materials.has("Ivory teeth"));
  assert.ok([...materials].every((name) => !/hair/i.test(name)));
  assert.ok(meshes.some((m) => m.material.name === "Ochre skin" && m.geometry.attributes.color));
  assert.ok(Math.abs(asset.animations[1].duration - VERITY.songDuration) < 0.035);
  const mixer = new AnimationMixer(asset.scene),
    action = mixer.clipAction(asset.animations[1]);
  action.play();
  for (const t of [0, 3.5, 7, 14, 23, 33, 42, 48, 57, 70, 95, 120, 138]) {
    mixer.setTime(t);
    asset.scene.updateMatrixWorld(true);
    for (const m of meshes) m.computeBoundingBox();
    const b = new Box3().setFromObject(asset.scene);
    assert.ok(
      [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].every(
        Number.isFinite,
      ),
    );
    assert.ok(b.max.y - b.min.y < 3.8 && b.max.x - b.min.x < 4);
  }
  const bones = meshes[0].skeleton.bones;
  const cane = bones.find((b) => b.name === "Cane"), jaw = bones.find((b) => b.name === "Jaw");
  assert.ok(cane && jaw);
  mixer.setTime(42);
  assert.ok(cane.scale.x > .9);
  mixer.setTime(70);
  assert.ok(cane.scale.x < .01);
  action.stop();
  mixer.clipAction(asset.animations[0]).play();
  mixer.setTime(0);
  asset.scene.updateMatrixWorld(true);
  for (const name of ["Cane", "FootL", "FootR"]) {
    const index = bones.findIndex((bone) => bone.name === name);
    const transform = new Matrix4().multiplyMatrices(bones[index].matrixWorld, meshes[0].skeleton.boneInverses[index]);
    const direction = new Vector3(0, -1, 0).transformDirection(transform);
    assert.ok(direction.distanceTo(new Vector3(0, -1, 0)) < .001, name + " standing orientation");
  }
});
test("a visit spawns safely without editing terrain and catches only eligible players nearby", () => {
  const { game: g, peer } = setup(),
    edits = g.world.edits.size;
  assert.equal(summonVerity(g), true);
  tickVerity(g);
  assert.equal(g.world.edits.size, edits);
  assert.ok(danceLocked(g.player));
  assert.ok(danceLocked(peer.player));
  assert.equal(g.world.settlements["lord-verity"].active.phase, "arrival");
  assert.equal(summonVerity(g), false);
});
test("water, flying, solid obstructions, remote dimensions and disabled natural spawning cannot force a dance", () => {
  const { game: g, peer } = setup();
  g.player.inWater = true;
  peer.player.inWater = true;
  assert.equal(summonVerity(g), false);
  g.player.inWater = false;
  peer.player.inWater = false;
  g.player.flying = peer.player.flying = true;
  assert.equal(summonVerity(g), false);
  g.player.flying = peer.player.flying = false;
  g.dimension = "end";
  assert.equal(summonVerity(g), false);
  g.dimension = "overworld";
  const r = verityRecord(g.world);
  r.next = 0;
  g.rules.doMobSpawning = false;
  tickVerity(g);
  assert.equal(r.active, undefined);
});
test("forced dancing blocks movement, attacks and PvE damage while allowing at most one score per beat", () => {
  const { game: g, peer, session: m } = setup();
  summonVerity(g);
  for (let i = 0; i < 50; i++) tickVerity(g);
  assert.equal(peer.player.verityDance.phase, "dance");
  const start = { x: g.player.x, z: g.player.z },
    health = peer.player.health;
  Object.assign(g.player, { vx: 12, vz: 12 });
  updatePlayer(g, new Set(["KeyW", "Space"]), 1 / 60);
  assert.equal(g.player.x, start.x);
  assert.equal(g.player.z, start.z);
  damagePeer(m, peer, 10, "zombie");
  assert.equal(peer.player.health, health);
  const d = peer.player.verityDance;
  d.time = VERITY.beat;
  assert.equal(scoreVerityStep(g, peer.player, "right"), false);
  assert.equal(scoreVerityStep(g, peer.player, "left"), true);
  assert.equal(scoreVerityStep(g, peer.player, "left"), false);
  assert.equal(scoreVerityStep(g, peer.player, "right"), false);
  assert.equal(d.score, 2);
  const old = m.sent.length;
  m.execute({
    id: peer.id,
    seq: 88,
    realmEpoch: peer.realmEpoch,
    kind: "attack",
    payload: {},
  });
  assert.equal(m.sent.length, old + 1);
  assert.equal(m.sent.at(-1).ok, false);
});
test("the dance resolves, rewards once, preserves inventory/camera position, saves its cooldown and cancels on realm exit", () => {
  const { game: g, session: m, peer } = setup();
  summonVerity(g);
  tickVerity(g);
  const before = { x: g.player.x, y: g.player.y, z: g.player.z };
  for (let i = 0; i < Math.ceil(VERITY_DURATION * 20) + 10; i++) {
    for (const p of [g.player, peer.player])
      if (p.verityDance?.phase === "dance") {
        const d = p.verityDance,
          beat = Math.round(d.time / VERITY.beat);
        scoreVerityStep(g, p, VERITY.steps[beat % 8]);
      }
    g.world.tick++;
    tickVerity(g);
  }
  assert.equal(g.player.verityDance, undefined);
  assert.equal(peer.player.verityDance, undefined);
  assert.deepEqual({ x: g.player.x, y: g.player.y, z: g.player.z }, before);
  assert.equal(g.inventory.slots.find((s) => s?.id === "emerald")?.count, 1);
  assert.equal(peer.inventory.slots.find((s) => s?.id === "emerald")?.count, 1);
  const exported = exportRealm(realmState(g)),
    restored = restoreRealm(
      g.world.seed,
      "overworld",
      JSON.parse(JSON.stringify(exported)),
    );
  assert.equal(
    restored.world.settlements["lord-verity"].next,
    g.world.settlements["lord-verity"].next,
  );
  tickVerity(g);
  assert.equal(g.inventory.slots.find((s) => s?.id === "emerald")?.count, 1);
  peer.player.verityDance = { id: "test", phase: "dance", time: 0 };
  m.sharedRealm.switchPeer(peer, "end");
  assert.equal(peer.player.verityDance, undefined);
});

test("dance notes wait for accepted presses and timing windows never overlap", () => {
  assert.ok(VERITY_DURATION > 146 && VERITY_DURATION < 147);
  assert.equal(VERITY.beats, 244);
  assert.equal(VERITY_KEYS.KeyS, "clap");
  assert.equal(VERITY_KEYS.ArrowDown, "clap");
  assert.equal(VERITY_KEYS.Space, "clap");
  assert.ok(VERITY.good < VERITY.beat / 2);
  assert.equal(verityStickStep({ x: 0.9, y: 0.1 }, null), "right");
  assert.equal(verityStickStep({ x: 0.4, y: 0 }, "right"), "right");
  assert.equal(verityStickStep({ x: 0.1, y: 0 }, "right"), null);
  const d = { id: "long", phase: "dance", time: 100, used: [], score: 0 };
  const p = { verityDance: d };
  assert.equal(cleanDanceVisual(d).time, 100);
  assert.equal(verityNoteIndex(d), 0);
  d.time = VERITY.beat + VERITY.beatOffset - 0.29;
  assert.equal(verityHitBeat(d, "right"), -1);
  assert.equal(verityHitBeat(d, "left"), -1);
  d.time = VERITY.beat;
  assert.equal(verityHitBeat(d, "right"), -1);
  assert.equal(verityHitBeat(d, "left"), 1);
  assert.ok(scoreVerityStep({}, p, "left"));
  assert.equal(verityNoteIndex(d), 1);
  assert.equal(scoreVerityStep({}, p, "right"), false);
  d.time = VERITY.beat * 12;
  assert.equal(verityNoteIndex(d), 1);
  assert.equal(scoreVerityStep({}, p, "right"), true);
  assert.equal(verityNoteIndex(d), 2);
  assert.equal(d.score, 4);
  assert.equal(nextVerityBeat(d), 13);
});
test("dance timing interpolation is bounded and old saved notes retain their score", () => {
  const d = {
    id: "saved",
    phase: "dance",
    time: VERITY.beat * 5,
    used: [0, 2, 3],
    score: 5,
  };
  assert.equal(verityNoteIndex(d), 3);
  assert.equal(verityInputTime(d, d.time + 20), d.time + 0.1);
  assert.equal(verityInputTime(d, NaN), d.time);
  assert.equal(scoreVerityStep({}, { verityDance: d }, "clap", d.time), true);
  assert.equal(d.note, 4);
  assert.equal(d.score, 7);
  assert.deepEqual(d.used, [0, 2, 3, 5]);
});
test("an active visit from the previous release retains its 112 BPM clock, 256 notes and saved progress", () => {
  const { game: g } = setup();
  assert.equal(summonVerity(g), true);
  for (let i = 0; i < 51; i++) tickVerity(g);
  const record = verityRecord(g.world).active;
  delete record.choreography;
  delete g.player.verityDance.choreography;
  g.player.verityDance.note = 17;
  g.player.verityDance.score = 29;
  tickVerity(g);
  const dance = g.player.verityDance;
  assert.equal(dance.choreography, 1);
  assert.equal(verityBeat(dance), 60 / 112);
  assert.equal(verityBeatCount(dance), 256);
  assert.equal(verityDanceDuration(dance), 256 * 60 / 112);
  assert.equal(dance.note, 17);
  assert.equal(dance.score, 29);
});

test("dance locking blocks analog stick/touch motion and the raw keyboard fallback, then restores movement", () => {
  const { game: g } = setup();
  summonVerity(g);
  tickVerity(g);
  const before = { x: g.player.x, z: g.player.z };
  g.keys = new Set(["KeyW"]);
  g.controller = { lastDevice: "controller", move: { x: -1, y: -1 } };
  for (let i = 0; i < 120; i++)
    updatePlayer(g, new Set(["KeyW", "Space"]), 1 / 60);
  assert.deepEqual({ x: g.player.x, z: g.player.z }, before);
  g.controller.lastDevice = "touch";
  g.touch = { active: true, move: { x: 1, y: -1 }, config: {} };
  for (let i = 0; i < 120; i++) updatePlayer(g, new Set(["KeyW"]), 1 / 60);
  assert.deepEqual({ x: g.player.x, z: g.player.z }, before);
  delete g.player.verityDance;
  g.touch.active = false;
  for (let i = 0; i < 30; i++) updatePlayer(g, new Set(["KeyW"]), 1 / 60);
  assert.ok(Math.hypot(g.player.x - before.x, g.player.z - before.z) > 0.1);
});
