import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {
  BIO_ENERGY,
  BIO_SLIDE,
  biolizardSession,
  restoreBiolizardSession,
  stepBiolizard,
  biolizardTargets,
} from "../src/biolizard-simulation.js";
import { biolizardBotInput } from "./helpers/biolizard-bot.js";
import { BiolizardEnergy } from "../src/biolizard-energy.js";
function barrage(radius = 28) {
  const s = biolizardSession();
  Object.assign(s, { stage: "barrage", hp: 5, bossYaw: 0.35 });
  Object.assign(s.player, {
    radius,
    angle: 0.35,
    x: Math.sin(0.35) * radius,
    z: Math.cos(0.35) * radius,
  });
  return s;
}
function advance(s, input, seconds = 3) {
  const hits = [];
  for (let i = 0; i < seconds * 60; i++) {
    stepBiolizard(s, typeof input === "function" ? input(s) : input);
    for (const e of s.events) if (e.type === "damage") hits.push(e.cause);
  }
  return hits;
}
test("each charge launches exactly one high mouth ball, with no ball or charge overlap", () => {
  const s = barrage(),
    launches = [];
  let charge = null;
  for (let i = 0; i < 9 * 60; i++) {
    stepBiolizard(s, biolizardBotInput(s, []));
    if (s.volley) charge ??= s.age;
    assert.ok(s.projectiles.length <= 1);
    assert.ok(!(s.volley && s.projectiles.length));
    for (const e of s.events)
      if (e.type === "shot")
        launches.push({ age: s.age, ball: { ...s.projectiles[0] } });
  }
  assert.equal(launches.length, 4);
  assert.ok(launches[0].age - charge >= BIO_ENERGY.charge - 0.02);
  for (const { ball: q } of launches) {
    assert.equal(q.kind, "mouth");
    assert.equal(q.high, true);
    assert.ok(Math.abs(Math.hypot(q.x, q.z) - 23) < 0.6);
    assert.equal(q.y, BIO_ENERGY.highY);
  }
});
test("standing, circling and sprinting are caught by the single guided ball", () => {
  for (const radius of [22, 28, 33])
    for (const input of [
      {},
      { x: 1, boost: true },
      { x: -1, boost: true },
      { y: -1, boost: true },
      { y: 1, boost: true },
    ]) {
      const s = barrage(radius);
      assert.ok(
        advance(
          s,
          (state) => {
            const p = state.player;
            const gap = Math.min(
              Math.abs(
                Math.atan2(
                  Math.sin(p.angle - Math.PI / 2),
                  Math.cos(p.angle - Math.PI / 2),
                ),
              ),
              Math.abs(
                Math.atan2(
                  Math.sin(p.angle + Math.PI / 2),
                  Math.cos(p.angle + Math.PI / 2),
                ),
              ),
            );
            return { ...input, jump: gap < 0.23 && p.y < 0.1 };
          },
          5.5,
        ).includes("energy"),
        JSON.stringify({ radius, input }),
      );
    }
});
test("well-timed slides dodge mouth balls; jumping is not a substitute", () => {
  for (const radius of [22, 28, 33]) {
    const s = barrage(radius);
    assert.ok(
      !advance(s, (s) => biolizardBotInput(s, []), 10).includes("energy"),
      String(radius),
    );
    const jump = barrage(radius);
    assert.ok(
      advance(
        jump,
        (s) => ({ jump: s.age > 1.3 && s.player.y < 0.1 }),
        3.6,
      ).includes("energy"),
    );
  }
});
test("slide travels on a fresh press, coasts, finishes, and cannot restart from a held button", () => {
  const s = barrage();
  s.stage = "exposed";
  s.player.yaw = Math.PI / 2;
  const start = { ...s.player };
  stepBiolizard(s, { slide: true });
  assert.equal(s.action, "slide");
  assert.ok(s.slide);
  assert.ok(s.player.speed > 15);
  advance(s, { slide: true }, 1.3);
  assert.equal(s.slide, null);
  assert.notEqual(s.action, "slide");
  assert.ok(Math.hypot(s.player.x - start.x, s.player.z - start.z) > 7);
  stepBiolizard(s, {});
  stepBiolizard(s, { slide: true });
  assert.ok(s.slide);
  assert.equal(s.action, "slide");
});
test("jump cancels a settled slide, airborne presses do not duck, and damage cancels sliding", () => {
  const s = barrage();
  s.stage = "exposed";
  stepBiolizard(s, { slide: true });
  advance(s, {}, 0.3);
  stepBiolizard(s, { jump: true });
  assert.equal(s.slide, null);
  assert.ok(s.player.y > 0);
  stepBiolizard(s, { slide: true });
  assert.equal(s.slide, null);
  assert.equal(s.action, "jump");
});
test("active slide, charge and single-ball checkpoints restore, while malformed state is rejected", () => {
  const s = barrage();
  advance(s, {}, 0.95);
  assert.ok(s.volley);
  assert.deepEqual(restoreBiolizardSession(s).volley, s.volley);
  advance(s, {}, 0.5);
  assert.equal(s.projectiles[0].kind, "mouth");
  stepBiolizard(s, { slide: true });
  const copy = restoreBiolizardSession(s);
  assert.deepEqual(copy.slide, s.slide);
  assert.deepEqual(copy.projectiles, s.projectiles);
  advance(s, {}, 0.2);
  advance(copy, {}, 0.2);
  assert.deepEqual(copy.projectiles, s.projectiles);
  for (const bad of [
    { speed: Infinity },
    { passAge: -1 },
    { passed: "yes" },
    { speed: 4 },
    { high: false },
  ]) {
    const data = structuredClone(copy);
    Object.assign(data.projectiles[0], bad);
    assert.equal(restoreBiolizardSession(data), null);
  }
  const bad = structuredClone(copy);
  bad.slide = { age: 100, yaw: 0, speed: 16 };
  assert.equal(restoreBiolizardSession(bad), null);
});
test("old ring-wave checkpoints migrate to one mouth ball without touching world data", () => {
  const s = barrage();
  delete s.slide;
  delete s.slideCooldown;
  s.projectiles = [
    {
      kind: "pulse",
      x: 0,
      y: 3.05,
      z: 0,
      vx: 0,
      vz: 0,
      age: 0.1,
      speed: 19,
      ringRadius: 19.9,
      volleyId: 0,
      high: true,
    },
  ];
  const restored = restoreBiolizardSession(s);
  assert.ok(restored);
  assert.equal(restored.projectiles.length, 1);
  assert.equal(restored.projectiles[0].kind, "mouth");
  assert.ok(!("ringRadius" in restored.projectiles[0]));
  assert.equal(restored.slide, null);
});
test("one ball draws one large plasma sphere and animated lightning attached to it", () => {
  const s = barrage();
  advance(s, {}, 1.6);
  const field = new BiolizardEnergy(new T.Scene(), 1);
  field.frame(s);
  assert.equal(field.visibleOrbs, 1);
  assert.ok(field.lightning.geometry.drawRange.count >= 90);
  const m = new T.Matrix4(),
    position = new T.Vector3(),
    scale = new T.Vector3();
  field.orbs.getMatrixAt(0, m);
  m.decompose(position, new T.Quaternion(), scale);
  assert.ok(
    position.distanceTo(
      new T.Vector3(s.projectiles[0].x, s.projectiles[0].y, s.projectiles[0].z),
    ) < 0.001,
  );
  assert.ok(Math.abs(scale.x - BIO_ENERGY.highRadius) < 0.001);
  s.projectiles = [];
  s.volley = null;
  field.frame(s);
  assert.equal(field.visibleOrbs, 0);
  assert.equal(field.lightning.geometry.drawRange.count, 0);
});
test("input-only six-hit fight can finish with fresh slides and no damage", () => {
  const s = biolizardSession();
  let last = false,
    frames = 0;
  while (!["victory", "defeat"].includes(s.stage) && frames++ < 180 * 60) {
    const i = biolizardBotInput(s, biolizardTargets(s), last);
    last = !!i.attack;
    stepBiolizard(s, i);
  }
  assert.equal(s.stage, "victory");
  assert.equal(s.hits, 6);
  assert.equal(s.damage, 0);
});
