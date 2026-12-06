import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import * as T from "three";
import { MOB_INFO, ITEMS, DEFAULT_SETTINGS } from "../src/data.js";
import {
  RESOURCE_PACKS,
  selectGraphicsPack,
  voxelGraphics,
  CORE_CREATURES,
  isProtectedWeapon,
  canRestyleModel,
  originalAppearance,
} from "../src/resource-packs.js";
import { createMobModel } from "../src/models.js";
import { createMobModel as oldMob } from "../src/legacy-models.js";
import { weaponPixels, pistolPixels, WEAPON_IDS } from "../src/weapon-art.js";
import * as oldWeapon from "../src/legacy-weapon-art.js";
import { blockGeometry } from "../src/voxel-geometry.js";
import { finishVoxelObject } from "../src/voxel-design.js";
import { mockCanvas } from "./helpers/mock-canvas.js";
import { modelFingerprint } from "./helpers/model-fingerprint.js";
const reset = () => selectGraphicsPack("legacy");
test("the complete previous art sources are preserved verbatim and Legacy is selectable beside the new default", () => {
  const m = JSON.parse(
    readFileSync(
      new URL("../reference/legacy-resource-pack-2.35.0.json", import.meta.url),
    ),
  );
  for (const p of Object.values(m.originals))
    assert.equal(
      createHash("sha256")
        .update(readFileSync(new URL("../" + p.file, import.meta.url)))
        .digest("hex"),
      p.sha256,
    );
  assert.equal(DEFAULT_SETTINGS.texturePack, "voxel");
  assert.ok(RESOURCE_PACKS.some((p) => p.id === "legacy"));
});
test("Legacy produces the original creature geometry and original custom weapon pixels", () => {
  const restore = mockCanvas();
  reset();
  try {
    for (const type of Object.keys(MOB_INFO))
      assert.deepEqual(
        modelFingerprint(createMobModel({ type })),
        modelFingerprint(oldMob({ type })),
        type,
      );
    for (const id of WEAPON_IDS)
      assert.deepEqual(
        JSON.parse(JSON.stringify(weaponPixels(id))),
        JSON.parse(JSON.stringify(oldWeapon.weaponPixels(id))),
        id,
      );
    assert.deepEqual(
      JSON.parse(JSON.stringify(pistolPixels())),
      JSON.parse(JSON.stringify(oldWeapon.pistolPixels())),
    );
  } finally {
    restore();
    reset();
  }
});
test("standard creatures use finite block art while every existing custom creature retains its original model", () => {
  const restore = mockCanvas();
  selectGraphicsPack("voxel");
  try {
    for (const type of Object.keys(MOB_INFO)) {
      const m = createMobModel({ type });
      if (!CORE_CREATURES.has(type)) {
        assert.deepEqual(
          modelFingerprint(m),
          modelFingerprint(originalAppearance(() => oldMob({ type }))),
          type,
        );
        continue;
      }
      m.updateMatrixWorld(true);
      const bounds = new T.Box3().setFromObject(m);
      assert.equal(m.userData.resourcePack, "voxel", type);
      assert.ok(
        [...bounds.min.toArray(), ...bounds.max.toArray()].every(
          Number.isFinite,
        ),
        type,
      );
      m.traverse((o) => {
        assert.ok(o.matrixWorld.elements.every(Number.isFinite));
        if (o.isMesh) {
          assert.ok(
            o.geometry.attributes.position.array.every(Number.isFinite),
          );
          for (const material of Array.isArray(o.material)
            ? o.material
            : [o.material]) {
            assert.ok(!material.isMeshStandardMaterial);
            if (material.map) {
              assert.equal(material.map.magFilter, T.NearestFilter);
              assert.equal(material.map.generateMipmaps, false);
            }
          }
        }
      });
      if (type !== "boat") assert.ok(m.userData.head, type);
    }
  } finally {
    restore();
    reset();
  }
});
test("standard tools receive new profiles and every existing custom weapon keeps its exact art", () => {
  selectGraphicsPack("voxel");
  try {
    for (const id of WEAPON_IDS) {
      const p = weaponPixels(id);
      if (!p) continue;
      assert.ok(p.grid.flat().some((c) => p.palette[c]));
      if (isProtectedWeapon(id))
        assert.deepEqual(
          JSON.parse(JSON.stringify(p)),
          JSON.parse(JSON.stringify(oldWeapon.weaponPixels(id))),
          id,
        );
      else assert.equal(p.visualPack, "voxel");
      assert.ok(p.grid.every((r) => r.length === p.width));
    }
    for (const id of [
      "devin_sword",
      "hellfire_spear",
      "dirt_pickaxe",
      "chrome_bow",
    ])
      assert.deepEqual(
        weaponPixels(id).grid,
        oldWeapon.weaponPixels(id).grid,
        id,
      );
    for (const id of ["diamond_pickaxe", "iron_sword"])
      assert.notDeepEqual(
        weaponPixels(id).grid,
        oldWeapon.weaponPixels(id).grid,
        id,
      );
    assert.deepEqual(pistolPixels().grid, oldWeapon.pistolPixels().grid);
  } finally {
    reset();
  }
});
test("surface voxelization preserves normalized skin influences and leaves supplied geometry unchanged", () => {
  const source = new T.SphereGeometry(1, 16, 10),
    pos = source.attributes.position,
    skin = new Uint16Array(pos.count * 4),
    weights = new Float32Array(pos.count * 4);
  for (let i = 0; i < pos.count; i++) {
    skin[i * 4] = pos.getY(i) > 0 ? 1 : 0;
    weights[i * 4] = 1;
  }
  const colors = new Float32Array(pos.count * 3).fill(0.5);
  source.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  source.morphTargetsRelative = true;
  const delta = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) delta[i * 3] = 0.25;
  source.morphAttributes.position = [new T.Float32BufferAttribute(delta, 3)];
  source.setAttribute("skinIndex", new T.Uint16BufferAttribute(skin, 4));
  source.setAttribute("skinWeight", new T.Float32BufferAttribute(weights, 4));
  const original = Array.from(pos.array),
    g = blockGeometry(source, 12);
  assert.equal(g.userData.voxel, true);
  assert.ok(g.userData.cells > 0);
  assert.deepEqual(Array.from(pos.array), original);
  const n = g.attributes.normal;
  for (let i = 0; i < n.count; i++)
    assert.equal(
      Math.max(Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))),
      1,
    );
  const w = g.attributes.skinWeight;
  for (let i = 0; i < w.count; i++)
    assert.equal(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i), 1);
  assert.equal(g.attributes.skinIndex.count, g.attributes.position.count);
  assert.equal(g.attributes.color.count, g.attributes.position.count);
  assert.ok(g.attributes.color.array.every((v) => v === 0.5));
  assert.equal(g.morphAttributes.position.length, 1);
  assert.equal(
    g.morphAttributes.position[0].count,
    g.attributes.position.count,
  );
  assert.equal(g.morphAttributes.position[0].getX(0), 0.25);
});
test("arenas, entire scenes and unclassified custom models cannot be converted", () => {
  const restore = mockCanvas();
  selectGraphicsPack("voxel");
  try {
    for (const identity of [
      "sonic",
      "shadow",
      "giganto",
      "wyvern",
      "biolizard",
      "lord-verity",
      "unknown-future-custom-model",
    ]) {
      assert.equal(canRestyleModel(identity), false);
      const g = new T.SphereGeometry(1, 8, 6),
        material = new T.MeshStandardMaterial({ color: "#527346" }),
        m = new T.Mesh(g, material);
      finishVoxelObject(m, { identity });
      assert.equal(m.geometry, g);
      assert.equal(m.material, material);
    }
    const scene = new T.Scene(),
      m = new T.Mesh(
        new T.SphereGeometry(1, 8, 6),
        new T.MeshStandardMaterial(),
      );
    scene.add(m);
    const original = m.geometry;
    finishVoxelObject(scene, { identity: "cow" });
    assert.equal(m.geometry, original);
  } finally {
    restore();
    reset();
  }
});
test("all arena, custom actor, avatar and animation source files remain byte-identical to 2.35", () => {
  const baseline = JSON.parse(
    readFileSync(
      new URL("../reference/protected-graphics-2.36.0.json", import.meta.url),
    ),
  );
  for (const [name, hash] of Object.entries(baseline.files))
    assert.equal(
      createHash("sha256")
        .update(readFileSync(new URL("../" + name, import.meta.url)))
        .digest("hex"),
      hash,
      name,
    );
});
