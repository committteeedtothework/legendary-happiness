import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three";
import {
  RiftCollapse,
  riftShardState,
  RIFT_COLLAPSE_DURATION,
  RIFT_BURST_AT,
} from "../src/biolizard-rift.js";
import { ChamberOcclusion } from "../src/biolizard-occlusion.js";

test("a closing rift emits spreading finite glass shards and reclaims every owned GPU object", () => {
  const scene = new T.Scene(),
    portal = new T.Group();
  portal.add(new T.Mesh(new T.PlaneGeometry(1, 5), new T.MeshBasicMaterial()));
  scene.add(portal);
  let bursts = 0;
  const closure = new RiftCollapse(
    scene,
    { x: 12, y: 80, z: -15 },
    portal,
    112,
    () => bursts++,
  );
  assert.equal(closure.shards.count, 112);
  assert.deepEqual(closure.root.position.toArray(), [12, 82.3, -15]);
  const geometries = new Set(),
    materials = new Set(),
    freed = [];
  closure.root.traverse((o) => {
    if (o.geometry) geometries.add(o.geometry);
    if (o.material) materials.add(o.material);
  });
  for (const o of [...geometries, ...materials])
    o.addEventListener("dispose", () => freed.push(o));
  for (let i = 0; i < 112; i++) {
    const p = riftShardState(i, RIFT_BURST_AT + 1);
    assert.ok(Object.values(p).every(Number.isFinite));
    assert.ok(Math.hypot(p.x, p.z) > 2.5);
    assert.equal(riftShardState(i, 0).scale, 0);
  }
  closure.update(0.1);
  assert.ok(portal.scale.x < 1);
  assert.equal(bursts, 0);
  assert.equal(portal.visible, true);
  const age = closure.age;
  closure.update(0);
  assert.equal(closure.age, age);
  for (let i = 0; i < Math.ceil(RIFT_COLLAPSE_DURATION * 60) + 2; i++)
    closure.update(1 / 60);
  assert.equal(closure.disposed, true);
  assert.equal(bursts, 1);
  assert.equal(closure.root.parent, null);
  assert.equal(scene.children.length, 0);
  assert.equal(freed.length, geometries.size + materials.size);
  closure.dispose();
  assert.equal(freed.length, geometries.size + materials.size);
});

test("ambient-occlusion prepass excludes transparent veils and restores existing visibility exactly", () => {
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera();
  const veil = new T.Mesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({ transparent: true }),
  );
  const wall = new T.Mesh(new T.BoxGeometry(), new T.MeshBasicMaterial());
  const hidden = veil.clone();
  hidden.visible = false;
  const dust = new T.Points(new T.BufferGeometry(), new T.PointsMaterial());
  scene.add(veil, wall, hidden, dust);
  const ao = new ChamberOcclusion(scene, camera, 32, 32, 8);
  ao._overrideVisibility();
  assert.equal(veil.visible, false);
  assert.equal(wall.visible, true);
  assert.equal(dust.visible, false);
  ao._restoreVisibility();
  assert.equal(veil.visible, true);
  assert.equal(wall.visible, true);
  assert.equal(dust.visible, true);
  assert.equal(hidden.visible, false);
  ao.dispose();
});

test("Biolizard's full defeat spans recoil, collapse and a stable held final pose", () => {
  const bytes = readFileSync(
    new URL("../public/models/biolizard/biolizard-rigged.glb", import.meta.url),
  );
  const size = bytes.readUInt32LE(12),
    j = JSON.parse(bytes.subarray(20, 20 + size).toString()),
    binary = 28 + size;
  const read = (index) => {
    const a = j.accessors[index],
      v = j.bufferViews[a.bufferView],
      count = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
    assert.equal(a.componentType, 5126);
    return Array.from({ length: a.count * count }, (_, i) =>
      bytes.readFloatLE(
        binary + (v.byteOffset || 0) + (a.byteOffset || 0) + i * 4,
      ),
    );
  };
  const clip = j.animations.find((a) => a.name === "Defeat");
  assert.ok(clip);
  let moving = 0;
  for (const c of clip.channels) {
    const sampler = clip.samplers[c.sampler],
      times = read(sampler.input),
      values = read(sampler.output),
      stride = values.length / times.length;
    assert.ok(Math.abs(times.at(-1) - 6.5) < 0.01);
    assert.ok(values.every(Number.isFinite));
    if (c.target.path === "rotation" || c.target.path === "translation") {
      const first = values.slice(0, stride),
        last = values.slice(-stride);
      if (last.some((v, i) => Math.abs(v - first[i]) > 0.005)) moving++;
      const before = values.slice(
        Math.max(0, times.length - 10) * stride,
        (Math.max(0, times.length - 10) + 1) * stride,
      );
      assert.ok(
        last.every((v, i) => Math.abs(v - before[i]) < 0.001),
        j.nodes[c.target.node].name,
      );
    }
  }
  assert.ok(moving >= 6);
});
