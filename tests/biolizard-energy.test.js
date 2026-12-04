import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {
  BIO_ENERGY,
  biolizardSession,
  restoreBiolizardSession,
  stepBiolizard,
} from "../src/biolizard-simulation.js";
import { biolizardBotInput } from "./helpers/biolizard-bot.js";
import { BiolizardEnergy } from "../src/biolizard-energy.js";
function barrage(radius = 28) {
  const s = biolizardSession();
  Object.assign(s, { stage: "barrage", hp: 5 });
  Object.assign(s.player, {
    radius,
    angle: 0.35,
    x: Math.sin(0.35) * radius,
    z: Math.cos(0.35) * radius,
  });
  return s;
}
function advance(s, input, seconds = 2.9) {
  const hits = [];
  for (let i = 0; i < seconds * 60; i++) {
    stepBiolizard(s, typeof input === "function" ? input(s) : input);
    for (const e of s.events) if (e.type === "damage") hits.push(e.cause);
  }
  return hits;
}
test("each volley visibly charges before firing; high and low waves alternate without overlap", () => {
  const s = barrage();
  let charge = null,
    first = null;
  const times = [];
  for (let i = 0; i < 6 * 60; i++) {
    stepBiolizard(s, { slide: true });
    if (s.volley && !charge) charge = { age: s.age, high: s.volley.high };
    for (const e of s.events)
      if (e.type === "shot") {
        times.push({ age: s.age, high: e.high });
        first ||= s.projectiles[0];
      }
    assert.ok(s.projectiles.filter((q) => q.kind === "pulse").length <= 1);
  }
  assert.equal(charge.high, true);
  assert.ok(times[0].age - charge.age >= BIO_ENERGY.charge - 0.02);
  assert.deepEqual(
    times.map((q) => q.high),
    [true, false, true],
  );
  assert.equal(first.kind, "pulse");
  assert.ok(first.speed > 18);
});
test("standing, circling and outward sprinting cannot bypass a high wave at any part of the walkway", () => {
  for (const radius of [22, 27.5, 33])
    for (const input of [
      {},
      { x: 1, boost: true },
      { x: -1, boost: true },
      { y: -1, boost: true },
      { y: 1, boost: true },
    ]) {
      const s = barrage(radius);
      assert.ok(
        advance(s, (state) => {
          const p = state.player,
            channel = Math.min(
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
          return { ...input, jump: channel < 0.23 && p.y < 0.1 };
        }).includes("energy"),
        JSON.stringify({ radius, input }),
      );
    }
});
test("sliding clears the high wave throughout the walkway; jumping the high wave does not", () => {
  for (const radius of [22, 27.5, 33]) {
    const slide = barrage(radius);
    assert.ok(!advance(slide, { slide: true }).includes("energy"));
    const jump = barrage(radius);
    assert.ok(
      advance(jump, (s) => {
        const q = s.projectiles[0];
        return {
          jump:
            q &&
            q.high &&
            (s.player.radius - q.ringRadius) / q.speed < 0.44 &&
            s.player.y < 0.1,
        };
      }).includes("energy"),
    );
  }
});
test("the telegraphed low wave can be jumped but defeats a policy that only ducks", () => {
  for (const radius of [22, 28, 33]) {
    const duck = barrage(radius);
    assert.ok(advance(duck, { slide: true }, 5).includes("energy"));
    const dodge = barrage(radius);
    assert.ok(
      !advance(dodge, (s) => biolizardBotInput(s, [], false), 7.2).includes(
        "energy",
      ),
    );
  }
});
test("pending charges and travelling pulses survive a checkpoint; corrupt wave metadata is rejected", () => {
  const s = barrage();
  advance(s, { slide: true }, 0.95);
  assert.ok(s.volley);
  const charge = restoreBiolizardSession(s);
  assert.ok(charge);
  assert.deepEqual(charge.volley, s.volley);
  advance(s, { slide: true }, 0.7);
  assert.ok(s.projectiles[0]?.kind === "pulse");
  const copy = restoreBiolizardSession(s);
  assert.ok(copy);
  assert.deepEqual(copy.projectiles, s.projectiles);
  advance(s, { slide: true }, 0.5);
  advance(copy, { slide: true }, 0.5);
  assert.deepEqual(copy.projectiles, s.projectiles);
  for (const override of [
    { speed: Infinity },
    { ringRadius: NaN },
    { speed: 4 },
    { high: "high" },
    { ringRadius: 30 },
  ]) {
    const bad = structuredClone(charge);
    bad.volley = null;
    bad.projectiles = [
      {
        ...copy.projectiles[0],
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
        ...override,
      },
    ];
    assert.equal(restoreBiolizardSession(bad), null);
  }
});
test("one pulse draws a continuous ring of large plasma spheres and animated lightning", () => {
  const s = barrage();
  advance(s, { slide: true }, 1.6);
  const scene = new T.Scene(),
    field = new BiolizardEnergy(scene, 1);
  field.frame(s);
  assert.equal(field.visibleOrbs, 64);
  assert.ok(field.lightning.geometry.drawRange.count > 400);
  const matrix = new T.Matrix4();
  field.orbs.getMatrixAt(0, matrix);
  const scale = new T.Vector3();
  matrix.decompose(new T.Vector3(), new T.Quaternion(), scale);
  assert.ok(Math.abs(scale.x - BIO_ENERGY.highRadius) < 0.001);
  assert.equal(field.orbs.geometry.attributes.energyHigh.getX(0), 1);
  s.projectiles = [];
  s.volley = null;
  field.frame(s);
  assert.equal(field.visibleOrbs, 0);
  assert.equal(field.lightning.geometry.drawRange.count, 0);
});
