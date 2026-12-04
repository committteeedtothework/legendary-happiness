import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { ShadowAvatar } from "../src/shadow-model.js";
import { shadowMotion, shadowSkateStroke } from "../src/shadow-motion.js";

const source = readFileSync(
  new URL("../public/models/shadow/shadow.glb", import.meta.url),
);
// Node needs no image decoder for joint/geometry tests. Retain every real vertex,
// skin weight, bind matrix and joint, substituting only texture-free materials in
// this test-local parse. The browser proof loads the complete original textures.
const jsonSize = source.readUInt32LE(12);
const json = JSON.parse(source.subarray(20, 20 + jsonSize));
json.materials = json.materials.map(({ name }) => ({
  name,
  doubleSided: true,
}));
delete json.images;
delete json.textures;
delete json.extensionsUsed;
const encoded = Buffer.from(JSON.stringify(json));
const padded = Math.ceil(encoded.length / 4) * 4;
const bytes = Buffer.alloc(20 + padded + source.length - 20 - jsonSize, 32);
source.copy(bytes, 0, 0, 12);
bytes.writeUInt32LE(bytes.length, 8);
bytes.writeUInt32LE(padded, 12);
bytes.writeUInt32LE(0x4e4f534a, 16);
encoded.copy(bytes, 20);
source.copy(bytes, 20 + padded, 20 + jsonSize);
const asset = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  "",
);
const state = () => ({
  player: { x: 0, y: 0, z: 0, yaw: 0, speed: 0, vy: 0 },
  action: "idle",
  stage: "chase",
  time: 0,
  actionAge: 0,
  age: 0,
  invulnerable: 0,
});
const tick = (a, s, count = 90, dt = 1 / 60) => {
  for (let i = 0; i < count; i++) {
    s.time += dt;
    a.frame(s, dt);
  }
};
const point = (a, name) =>
  a.root.worldToLocal(a.byName(name).getWorldPosition(new T.Vector3()));

test("real eyelid joints open persistently without altering the cached source skeleton or GLB", () => {
  const originalBones = [];
  asset.scene.traverse((o) => {
    if (o.isBone) originalBones.push([o, o.quaternion.clone()]);
  });
  const a = new ShadowAvatar(asset),
    s = state();
  for (const action of [
    "idle",
    "skate",
    "jump",
    "homing",
    "slide",
    "grind",
    "hurt",
  ]) {
    s.action = action;
    tick(a, s, 10);
    for (const [bone, q] of originalBones) {
      assert.ok(bone.quaternion.equals(q), "cached asset mutated");
      const posed = a.bones[bone.name];
      if (/^EyelidBase_/.test(bone.name))
        assert.ok(
          Math.abs(
            posed.quaternion.angleTo(q) -
              (/T\d*_/.test(bone.name) ? 0.55 : 0.34),
          ) < 1e-5,
        );
    }
  }
  assert.equal(
    createHash("sha256").update(source).digest("hex"),
    "9cf805c10e856166526c2f163a03b70b34cc93b8cb3c7e4a44f96bf832598357",
  );
  a.model.traverse((o) => {
    if (!o.isMesh) return;
    const original = asset.scene.getObjectByName(o.name);
    assert.equal(o.geometry, original.geometry);
    assert.notEqual(o.material, original.material);
  });
});

test("leg IK drives the true calf hierarchy and reaches targets under actor yaw/translation", () => {
  const a = new ShadowAvatar(asset),
    s = state();
  Object.assign(s.player, { x: 11, z: -7, yaw: 1.37 });
  tick(a, s);
  for (const side of ["L", "R"]) {
    const target = a.legs[side].rest
      .clone()
      .add(new T.Vector3(side === "L" ? 0.1 : -0.1, 0.15, 0.12));
    const kneeMarker = a.byName("Knee_" + side).quaternion.clone();
    a.leg(side, target);
    a.root.updateMatrixWorld(true);
    assert.ok(point(a, "Foot_" + side).distanceTo(target) < 1e-5);
    assert.ok(
      a.byName("Knee_" + side).quaternion.equals(kneeMarker),
      "leaf marker must not be used as lower leg",
    );
    const hip = point(a, "Thigh_" + side),
      calf = point(a, "Calf_" + side),
      foot = point(a, "Foot_" + side);
    assert.ok(Math.abs(hip.distanceTo(calf) - a.legs[side].upper) < 1e-5);
    assert.ok(Math.abs(calf.distanceTo(foot) - a.legs[side].lower) < 1e-5);
  }
});

test("skating keeps overlapping low glides and a shorter, lifted recovery", () => {
  const samples = Array.from({ length: 100 }, (_, i) =>
    shadowSkateStroke(i / 100, 19),
  );
  assert.equal(samples.filter((s) => s.glide).length, 64);
  assert.ok(samples.filter((s) => s.glide).every((s) => s.lift === 0));
  assert.ok(Math.max(...samples.map((s) => s.lift)) > 0.16);
  assert.ok(Math.max(...samples.map((s) => s.outward)) > 0.2);
  assert.ok(
    Math.abs(shadowSkateStroke(1 - 1e-7, 19).z - shadowSkateStroke(0, 19).z) <
      1e-5,
  );
  for (let i = 0; i < 100; i++)
    assert.ok(
      shadowSkateStroke(i / 100, 19).glide ||
        shadowSkateStroke(i / 100 + 0.5, 19).glide,
    );
});

test("spin attacks tuck both feet toward the body and reset their visual clock on entry", () => {
  const a = new ShadowAvatar(asset),
    s = state();
  tick(a, s);
  const idleFootY = point(a, "Foot_L").y;
  s.action = "homing";
  s.actionAge = 900; // stale simulation age must not cause a first-frame spin snap
  a.frame(s);
  assert.equal(Math.abs(a.spin.rotation.x), 0);
  tick(a, s, 25);
  a.spin.rotation.set(0, 0, 0);
  a.root.updateMatrixWorld(true);
  assert.ok(point(a, "Foot_L").y > idleFootY + 0.45);
  assert.ok(point(a, "Foot_R").y > idleFootY + 0.45);
  assert.ok(
    shadowMotion(
      { ...s, action: "jump", player: { ...s.player, vy: 8 } },
      0,
      0.2,
    ).curl >
      shadowMotion(
        { ...s, action: "jump", player: { ...s.player, vy: -8 } },
        0,
        0.2,
      ).curl,
  );
});

test("grinding places the shoes in tandem and landing adds a transient compression", () => {
  const a = new ShadowAvatar(asset),
    s = state();
  s.action = "grind";
  tick(a, s);
  const left = point(a, "Foot_L"),
    right = point(a, "Foot_R");
  assert.ok(Math.abs(left.x - right.x) < 0.16);
  assert.ok(Math.abs(left.z - right.z) > 0.5);
  s.action = "jump";
  s.player.y = 0.3;
  s.player.vy = -12;
  tick(a, s, 1);
  s.action = "idle";
  s.player.y = 0;
  s.player.vy = 0;
  tick(a, s, 8);
  assert.ok(a.bodyDip < -0.08);
  tick(a, s, 90);
  assert.ok(Math.abs(a.bodyDip) < 0.012);
});

test("victory watches the collapse through 4.5 seconds then composes the arms at the chest", () => {
  const a = new ShadowAvatar(asset),
    s = state();
  s.stage = "victory";
  for (const age of [0, 2, 4, 4.5]) {
    s.age = age;
    tick(a, s);
    assert.equal(shadowMotion(s, 0, 0).triumph, 0);
    assert.ok(point(a, "Hand_L").y < point(a, "Spine1").y);
    assert.ok(point(a, "Hand_R").y < point(a, "Spine1").y);
  }
  s.age = 6;
  tick(a, s);
  assert.equal(shadowMotion(s, 0, 0).triumph, 1);
  for (const side of ["L", "R"]) {
    assert.ok(point(a, "Hand_" + side).y > point(a, "Spine1").y);
    assert.ok(point(a, "Hand_" + side).y < point(a, "Head").y);
  }
});

test("animation cadence is frame-rate independent, finite and has no accumulating model offset", () => {
  const a = new ShadowAvatar(asset),
    b = new ShadowAvatar(asset),
    s = state(),
    t = state();
  s.action = t.action = "skate";
  s.player.speed = t.player.speed = 19;
  tick(a, s, 120, 1 / 60);
  tick(b, t, 60, 1 / 30);
  assert.ok(Math.abs(a.phase - b.phase) < 1e-10);
  assert.ok(a.model.position.distanceTo(b.model.position) < 0.008);
  for (const action of ["slide", "jump", "homing", "grind", "hurt", "idle"]) {
    s.action = action;
    tick(a, s, 90);
    for (const bone of Object.values(a.bones))
      assert.ok(bone.quaternion.toArray().every(Number.isFinite));
  }
  assert.ok(Math.abs(a.model.position.y - a.basePosition.y) < 0.012);
});

test("victory stays visible, settles and breathes when simulation time/invulnerability are frozen", () => {
  const a = new ShadowAvatar(asset),
    s = state();
  Object.assign(s, {
    stage: "victory",
    time: 1 / 14,
    invulnerable: 2.5,
    age: 1,
  });
  Object.assign(s.player, { x: 0, y: 1.8, z: 28, yaw: 0 });
  const saved = JSON.stringify(s);
  a.frame(s);
  assert.equal(a.root.visible, true);
  assert.equal(a.root.position.y, 0);
  const forward = new T.Vector3(0, 0, 1).applyQuaternion(a.root.quaternion);
  assert.ok(forward.z < -0.99, "watch the boss at the chamber center");
  assert.equal(JSON.stringify(s), saved);
  const dip = shadowMotion(s, 0, 0).dip;
  assert.notEqual(shadowMotion({ ...s, age: 1.5 }, 0, 0).dip, dip);
});

test("homing follows the target flight vector and descent prepares an upright landing", () => {
  const a = new ShadowAvatar(asset),
    s = state();
  s.action = "homing";
  s.homing = { from: { x: 0, y: 1, z: 0 }, to: { x: 3, y: 5, z: 7 } };
  a.frame(s);
  const forward = new T.Vector3(0, 0, 1).applyQuaternion(a.root.quaternion);
  assert.ok(forward.distanceTo(new T.Vector3(3, 4, 7).normalize()) < 1e-6);
  s.action = "jump";
  Object.assign(s.player, { y: 0.05, vy: -8 });
  const motion = shadowMotion(s, 0, 0.7);
  assert.ok(motion.curl < 0.01);
  assert.ok(Math.abs(motion.roll) < 0.04);
});
