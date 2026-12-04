import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { BiolizardActor } from "../src/biolizard-model.js";
import { BIOLIZARD_GLB } from "../src/biolizard-model-data.js";

const bytes = readFileSync(
  new URL("../public/models/biolizard/biolizard-rigged.glb", import.meta.url),
);
// CPU-only: load actual geometry, skins and animation; skip image decoding.
const loader = new GLTFLoader().register(() => ({
  name: "CPUTextureStub",
  loadTexture: async () => new T.Texture(),
}));
const asset = await loader.parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  "",
);
const actor = () =>
  new BiolizardActor(asset, { capabilities: { getMaxAnisotropy: () => 1 } }, 1);
const state = (extra = {}) => ({
  stage: "barrage",
  time: 15,
  age: 3,
  bossYaw: 0,
  shot: 0,
  projectiles: [],
  ...extra,
});
const pose = (a) =>
  Object.values(a.bones).flatMap((b) => [
    ...b.position,
    ...b.quaternion,
    ...b.scale,
  ]);
const near = (a, b, tolerance = 1e-6) => {
  assert.equal(a.length, b.length);
  assert.ok(
    a.every((v, i) => Number.isFinite(v) && Math.abs(v - b[i]) < tolerance),
    `maximum pose delta ${Math.max(...a.map((v, i) => Math.abs(v - b[i])))}`,
  );
};

test("charge grows for the full 0.72 seconds and distinguishes high/low anticipation", () => {
  const a = actor(),
    angles = [];
  for (const age of [0, 0.18, 0.36, 0.54, 0.72]) {
    a.frame(state({ volley: { age, high: true } }), 0);
    angles.push(a.bones.Jaw.rotation.x);
  }
  for (let i = 1; i < angles.length; i++) assert.ok(angles[i] > angles[i - 1]);
  assert.ok(angles.at(-1) - angles[0] > 0.25);
  a.frame(state({ volley: { age: 0.72, high: true } }), 0);
  const high = a.bones.Head.rotation.x;
  a.frame(state({ volley: { age: 0.72, high: false } }), 0);
  assert.ok(a.bones.Head.rotation.x - high > 0.045);
});

test("every fired volley recoils once using saved projectile age, then settles", () => {
  const a = actor();
  a.frame(state(), 0);
  const rest = a.bones.Head.rotation.x;
  for (const shot of [1, 2, 8]) {
    a.frame(
      state({ shot, projectiles: [{ age: 0.125 }, { age: 1.49 }] }),
      1 / 60,
    );
    assert.ok(rest - a.bones.Head.rotation.x > 0.1);
    a.frame(state({ shot, projectiles: [{ age: 0.4 }] }), 0);
    assert.ok(Math.abs(rest - a.bones.Head.rotation.x) < 1e-6);
  }
});

test("pause, changed render rates and checkpoint restore preserve every bone without mutating session state", () => {
  const a = actor();
  for (const stage of [
    "intro",
    "chase",
    "barrage",
    "exposed",
    "eggs",
    "gravity",
    "hit",
    "victory",
  ]) {
    for (const age of [0.1, 3, 7]) {
      const s = state({
        stage,
        age,
        volley: { age: 0.63, high: true },
        shot: 2,
        projectiles: [{ age: 0.15 }],
      });
      const saved = JSON.stringify(s);
      a.frame(s, 1 / 30);
      const expected = pose(a);
      for (let i = 0; i < 20; i++) a.frame(s, 0);
      near(pose(a), expected);
      a.frame(s, 1 / 144);
      near(pose(a), expected);
      const restored = actor();
      restored.frame(JSON.parse(saved), 0);
      near(pose(restored), expected);
      assert.equal(JSON.stringify(s), saved);
    }
  }
});

test("all looping clips meet at the seam and defeat reaches and holds its complete final pose", () => {
  for (const clip of asset.animations) {
    if (["Defeat", "Hurt"].includes(clip.name)) continue;
    for (const track of clip.tracks) {
      const stride = track.getValueSize();
      assert.ok(
        Array.from(track.values.slice(0, stride)).every(
          (v, i) =>
            Math.abs(v - track.values[track.values.length - stride + i]) < 1e-5,
        ),
        `${clip.name}: ${track.name} loop seam`,
      );
    }
  }
  assert.equal(asset.animations.find((c) => c.name === "Defeat").duration, 6.5);
  const a = actor();
  a.frame(state({ stage: "victory", age: 6.5 }), 0);
  const final = pose(a);
  a.frame(state({ stage: "victory", age: 6 }), 0);
  near(pose(a), final, 2e-6);
  a.frame(state({ stage: "victory", age: 600, time: 615 }), 1 / 30);
  near(pose(a), final);
});

const unpack = (b) => {
  const size = b.readUInt32LE(12);
  return {
    j: JSON.parse(b.subarray(20, 20 + size)),
    bin: b.subarray(28 + size),
  };
};
const hash = (b) => createHash("sha256").update(b).digest("hex");
test("embedded source images, UVs and normalized rest geometry retain the supplied content", () => {
  const source = readFileSync(
    new URL("../public/models/biolizard/biolizard-source.glb", import.meta.url),
  );
  assert.equal(
    hash(source),
    "ff9360617d38ce881ac64d7f2525ba13152d91213275c45d6985acfa432c695d",
  );
  const info = JSON.parse(
    readFileSync(
      new URL("../public/models/biolizard/model-info.json", import.meta.url),
    ),
  );
  assert.equal(info.sourceSHA256, hash(source));
  assert.equal(info.riggedSHA256, hash(bytes));
  assert.equal(BIOLIZARD_GLB.sha256, hash(bytes));
  assert.equal(hash(Buffer.from(BIOLIZARD_GLB.base64, "base64")), hash(bytes));
  const a = unpack(source),
    b = unpack(bytes);
  const images = ({ j, bin }) =>
    j.images
      .map((im) => {
        const v = j.bufferViews[im.bufferView];
        return hash(
          bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength),
        );
      })
      .sort();
  assert.deepEqual(images(a), images(b));
  const values = ({ j, bin }, index) => {
    const acc = j.accessors[index],
      v = j.bufferViews[acc.bufferView];
    const width = { VEC2: 2, VEC3: 3 }[acc.type];
    return Array.from({ length: acc.count }, (_, i) =>
      Array.from({ length: width }, (_, k) =>
        bin.readFloatLE(
          (v.byteOffset || 0) +
            (acc.byteOffset || 0) +
            i * (v.byteStride || width * 4) +
            k * 4,
        ),
      ),
    );
  };
  // Re-export may merge identical vertices. Compare all indexed triangle
  // corners after the source scene's original axis transform/normalization.
  const corners = (data, normalized) => {
    const worlds = new Map();
    const walk = (index, parent) => {
      const n = data.j.nodes[index];
      const local = n.matrix
        ? new T.Matrix4().fromArray(n.matrix)
        : new T.Matrix4().compose(
            new T.Vector3(...(n.translation || [0, 0, 0])),
            new T.Quaternion(...(n.rotation || [0, 0, 0, 1])),
            new T.Vector3(...(n.scale || [1, 1, 1])),
          );
      const world = parent.clone().multiply(local);
      if (n.mesh !== undefined) worlds.set(n.mesh, world);
      for (const c of n.children || []) walk(c, world);
    };
    for (const n of data.j.scenes[0].nodes) walk(n, new T.Matrix4());
    return data.j.meshes
      .flatMap((m, mi) =>
        m.primitives.flatMap((p) => {
          const pos = values(data, p.attributes.POSITION),
            uv = values(data, p.attributes.TEXCOORD_0);
          const acc = data.j.accessors[p.indices],
            v = data.j.bufferViews[acc.bufferView];
          const size = { 5121: 1, 5123: 2, 5125: 4 }[acc.componentType];
          return Array.from({ length: acc.count }, (_, i) => {
            const index = data.bin.readUIntLE(
              (v.byteOffset || 0) + (acc.byteOffset || 0) + i * size,
              size,
            );
            const xyz = new T.Vector3(...pos[index]).applyMatrix4(
              worlds.get(mi),
            );
            if (!normalized)
              xyz.set(
                (xyz.x - 0.182) * 0.49,
                (xyz.y + 1.378685) * 0.49,
                xyz.z * 0.49,
              );
            return [...uv[index], ...xyz];
          });
        }),
      )
      .sort((a, b) => {
        for (let i = 0; i < a.length; i++)
          if (Math.abs(a[i] - b[i]) > 1e-5) return a[i] - b[i];
        return 0;
      })
      .flat();
  };
  near(corners(a, false), corners(b, true), 2e-5);
});

test("chase feet stay on the contact plane for most of each crawl cycle", () => {
  const a = actor(),
    skeleton = a.model.getObjectByProperty("isSkinnedMesh", true).skeleton;
  const tips = [
    ["Front", "L", -1],
    ["Rear", "R", 1],
    ["Front", "R", 1],
    ["Rear", "L", -1],
  ].map(([label, side, sign]) => {
    const bone = a.bones[label + "Foot" + side];
    return {
      bone,
      local: new T.Vector3(
        sign * 7.2,
        0.35,
        label === "Front" ? 7.5 : -6.5,
      ).applyMatrix4(skeleton.boneInverses[skeleton.bones.indexOf(bone)]),
      heights: [],
    };
  });
  const duration = asset.animations.find((c) => c.name === "Chase").duration;
  for (let i = 0; i < 152; i++) {
    a.frame(state({ stage: "chase", time: (duration * i) / 152 }), 0);
    a.root.updateMatrixWorld(true);
    for (const tip of tips)
      tip.heights.push(tip.local.clone().applyMatrix4(tip.bone.matrixWorld).y);
  }
  for (const tip of tips) {
    assert.ok(
      Math.abs(Math.min(...tip.heights) - 0.35) < 0.002,
      `${tip.bone.name} min=${Math.min(...tip.heights)} max=${Math.max(...tip.heights)}`,
    );
    assert.ok(
      Math.max(...tip.heights) > 0.63 && Math.max(...tip.heights) < 0.68,
      tip.bone.name,
    );
    assert.ok(
      tip.heights.filter((y) => y < 0.36).length / tip.heights.length > 0.7,
      `${tip.bone.name} planted=${tip.heights.filter((y) => y < 0.36).length / tip.heights.length} heights=${tip.heights.slice(0, 12)}`,
    );
  }
});

test("all clips and charge/launch extremes have finite bounded skinned geometry", (t) => {
  const a = actor(),
    report = {};
  const measure = (s, box) => {
    a.frame(s, 0);
    a.root.updateMatrixWorld(true);
    box.union(new T.Box3().setFromObject(a.root, true));
  };
  for (const [stage, clip] of [
    ["intro", "Idle"],
    ["chase", "Chase"],
    ["barrage", "Barrage"],
    ["exposed", "Exposed"],
    ["hit", "Hurt"],
    ["victory", "Defeat"],
  ]) {
    const box = new T.Box3(),
      duration = asset.animations.find((c) => c.name === clip).duration;
    for (let i = 0; i <= Math.ceil(duration * 24); i++) {
      const time = Math.min(duration, i / 24);
      measure(
        state({
          stage,
          time,
          age: ["hit", "victory"].includes(stage) ? time : time + 1,
        }),
        box,
      );
    }
    report[clip] = {
      min: box.min.toArray().map((v) => +v.toFixed(3)),
      max: box.max.toArray().map((v) => +v.toFixed(3)),
    };
  }
  const overlay = new T.Box3();
  for (const stage of ["barrage", "gravity"])
    for (const high of [true, false])
      for (let i = 0; i <= 24; i++) {
        measure(
          state({ stage, volley: { high, age: (0.72 * i) / 24 } }),
          overlay,
        );
        measure(
          state({
            stage,
            shot: 2,
            projectiles: [{ kind: "pulse", age: (0.25 * i) / 24 }],
          }),
          overlay,
        );
      }
  report.ChargeAndRecoil = {
    min: overlay.min.toArray().map((v) => +v.toFixed(3)),
    max: overlay.max.toArray().map((v) => +v.toFixed(3)),
  };
  t.diagnostic(JSON.stringify(report));
  for (const bounds of Object.values(report)) {
    assert.ok([...bounds.min, ...bounds.max].every(Number.isFinite));
    assert.ok(bounds.min[0] > -15 && bounds.max[0] < 15);
    assert.ok(bounds.min[1] > -2.3 && bounds.max[1] < 10);
    assert.ok(bounds.min[2] > -22 && bounds.max[2] < 24);
  }
});
