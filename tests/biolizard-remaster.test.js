import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { BiolizardTrack } from "../src/biolizard-track.js";
import {
  biolizardRailPoint,
  railStart,
  weakPoint,
} from "../src/biolizard-simulation.js";
const file = (path) => readFileSync(new URL("../" + path, import.meta.url));
const sha = (b) => createHash("sha256").update(b).digest("hex");
const glb = (b) =>
  JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
function context() {
  const sources = [],
    c = {
      currentTime: 0,
      state: "running",
      sources,
      resume: async () => {
        c.state = "running";
      },
      createGain: () => ({
        gain: {
          value: 1,
          setTargetAtTime(v) {
            this.value = v;
          },
        },
        connect() {},
        disconnect() {},
      }),
      createBufferSource: () => {
        const s = {
          connect() {},
          disconnect() {},
          stop() {
            this.stopped = true;
          },
          start(...args) {
            this.startArgs = args;
          },
        };
        sources.push(s);
        return s;
      },
    };
  return c;
}
test("the supplied Biolizard model and recording retain their exact original bytes", () => {
  const model = file("public/models/biolizard/biolizard-source.glb"),
    song = file("public/audio/biolizard/boss-biolizard.mp3");
  assert.equal(model.length, 439812);
  assert.equal(song.length, 8247516);
  assert.equal(
    sha(model),
    "ff9360617d38ce881ac64d7f2525ba13152d91213275c45d6985acfa432c695d",
  );
  assert.equal(
    sha(song),
    "2dad09ed199b80a205c91b3fdd91cfdb4086a2213e62b1e3f21b7ea14c0b9270",
  );
  assert.match(glb(model).asset.extras.author, /sebyseb/);
});
test("the derivative retains the supplied topology/textures and adds twenty weighted joints and six motion clips", () => {
  const a = glb(file("public/models/biolizard/biolizard-source.glb")),
    b = glb(file("public/models/biolizard/biolizard-rigged.glb"));
  assert.equal(b.meshes.length, a.meshes.length);
  assert.equal(b.images.length, a.images.length);
  assert.equal(b.skins[0].joints.length, 20);
  const triangles = (j) =>
    j.meshes
      .flatMap((m) => m.primitives)
      .reduce((n, p) => n + j.accessors[p.indices].count / 3, 0);
  assert.equal(triangles(a), triangles(b));
  assert.deepEqual(b.animations.map((a) => a.name).sort(), [
    "Barrage",
    "Chase",
    "Defeat",
    "Exposed",
    "Hurt",
    "Idle",
  ]);
  for (const mesh of b.meshes)
    for (const p of mesh.primitives) {
      assert.ok(p.attributes.JOINTS_0 !== undefined);
      assert.ok(p.attributes.WEIGHTS_0 !== undefined);
      assert.ok(p.attributes.TEXCOORD_0 !== undefined);
    }
  for (const a of b.animations) assert.ok(a.channels.length >= 20, a.name);
});
test("the complete soundtrack starts at zero and loops across its full duration", async () => {
  const c = context(),
    t = new BiolizardTrack(c, {}, { duration: 206.1 });
  await t.play();
  const s = c.sources[0];
  assert.deepEqual(s.startArgs, [0, 0]);
  assert.equal(s.loop, true);
  assert.equal(s.loopStart, 0);
  assert.equal(s.loopEnd, 206.1);
  c.currentTime = 205.9;
  assert.equal(t.loops, 0);
  assert.ok(t.currentTime > 205);
  c.currentTime = 206.4;
  assert.equal(t.loops, 1);
  assert.ok(Math.abs(t.currentTime - 0.3) < 1e-9);
});
test("pause freezes the actual music position and resume retains it without a restart", async () => {
  const c = context(),
    t = new BiolizardTrack(c, {}, { duration: 206.1 });
  await t.play();
  c.currentTime = 17.25;
  t.pause();
  c.currentTime = 40;
  assert.equal(t.currentTime, 17.25);
  await t.play();
  assert.deepEqual(c.sources[1].startArgs, [0, 17.25]);
  c.currentTime = 41;
  assert.equal(t.currentTime, 18.25);
  t.dispose();
  assert.equal(t.paused, true);
  assert.equal(c.sources[1].stopped, true);
});
test("a saved looped playhead resumes correctly and a fresh attempt starts from zero", async () => {
  const c = context(),
    saved = new BiolizardTrack(c, {}, { duration: 206 });
  saved.elapsed = 420;
  await saved.play();
  assert.deepEqual(c.sources[0].startArgs, [0, 8]);
  assert.equal(saved.loops, 2);
  saved.dispose();
  const fresh = new BiolizardTrack(c, {}, { duration: 206 });
  await fresh.play();
  assert.deepEqual(c.sources[1].startArgs, [0, 0]);
});
test("muting preserves uninterrupted progress through the complete recording", async () => {
  const c = context(),
    t = new BiolizardTrack(c, {}, { duration: 206 });
  await t.play();
  t.volume = 0;
  c.currentTime = 23;
  assert.equal(t.elapsed, 23);
  assert.equal(t.paused, false);
  assert.equal(t.gain.gain.value, 0);
  t.volume = 0.45;
  assert.equal(t.gain.gain.value, 0.45);
});
test("the curved grinding rail has matching visual/physical endpoints and smooth finite samples", () => {
  for (const yaw of [0, 0.7, -2]) {
    const s = { bossYaw: yaw },
      a = biolizardRailPoint(s, 0),
      b = biolizardRailPoint(s, 1);
    assert.deepEqual(a, { x: railStart(s).x, y: 1.4, z: railStart(s).z });
    assert.ok(Math.hypot(b.x - weakPoint(s).x, b.z - weakPoint(s).z) < 1e-8);
    assert.equal(b.y, 9);
    for (let i = 0; i <= 100; i++) {
      const p = biolizardRailPoint(s, i / 100);
      assert.ok([p.x, p.y, p.z].every(Number.isFinite));
    }
  }
  assert.ok(biolizardRailPoint({ bossYaw: 0 }, 0.5).x > 4);
});
