import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { enforcePixelData } from "../src/pixel-style.js";
import { ERA_PIXEL_ITEMS, eraItemPixels } from "../src/pixel-era-items.js";
import {
  creaturePixels,
  pixelCreatureMaterial,
} from "../src/pixel-creatures.js";
import { ERA_MOBS } from "../src/era-data.js";
import { createMobModel } from "../src/models.js";
import { mockCanvas } from "./helpers/mock-canvas.js";
test("item pixel contract retains exact approved colors, removes AA and bounds legacy palettes", () => {
  const original = new Uint8ClampedArray([
    80, 120, 40, 255, 1, 2, 3, 50, 80, 120, 40, 255,
  ]);
  enforcePixelData(original);
  assert.deepEqual(
    [...original],
    [80, 120, 40, 255, 0, 0, 0, 0, 80, 120, 40, 255],
  );
  const many = new Uint8ClampedArray(16 * 16 * 4);
  for (let i = 0; i < 256; i++)
    many.set([i, (i * 3) % 256, (i * 7) % 256, 240], i * 4);
  enforcePixelData(many);
  const colors = new Set();
  for (let i = 0; i < many.length; i += 4) {
    assert.equal(many[i + 3], 255);
    colors.add([...many.slice(i, i + 3)].join(","));
  }
  assert.ok(colors.size <= 32);
});
test("every new era resource has original 16px integer source art and bounded opaque palettes", () => {
  const signatures = new Set();
  for (const id of ERA_PIXEL_ITEMS) {
    const a = eraItemPixels(id);
    assert.equal(a.width, 16);
    assert.equal(a.height, 16);
    assert.ok(a.grid.every((r) => r.length === 16));
    assert.ok(Object.values(a.palette).every((c) => /^#[a-f0-9]{6}$/i.test(c)));
    assert.ok(a.grid.flat().includes("."));
    assert.ok(a.grid.flat().some((c) => a.palette[c]));
    signatures.add(JSON.stringify(a.grid));
  }
  assert.equal(signatures.size, ERA_PIXEL_ITEMS.length);
});
test("all prehistoric and future creatures use nearest 16px materials and jointed block geometry", () => {
  const done = mockCanvas();
  try {
    for (const [type, m] of Object.entries(ERA_MOBS)) {
      const model = createMobModel({ type, hp: m.health });
      assert.equal(model.userData.pixelStyle, "minecraft-inspired-16");
      assert.ok(model.userData.eraMaterials.length >= 4);
      for (const material of model.userData.eraMaterials) {
        assert.equal(material.type, "MeshLambertMaterial");
        assert.equal(material.map.magFilter, T.NearestFilter);
        assert.equal(material.map.minFilter, T.NearestFilter);
        assert.equal(material.map.generateMipmaps, false);
        assert.equal(material.map.image.width, 16);
      }
      model.traverse((o) => {
        if (o.isMesh) {
          assert.notEqual(o.geometry.type, "ConeGeometry");
          assert.ok(
            o.geometry.attributes.position.array.every(Number.isFinite),
          );
        }
      });
    }
  } finally {
    done();
  }
});
test("procedural future creature defaults produce readable low-palette source grids", () => {
  for (const type of [
    "tyrannosaurus",
    "mammoth",
    "chrome_sentinel",
    "future_service_bot",
  ]) {
    const p = creaturePixels(type, "#8ba8b7");
    assert.equal(p.grid.length, 16);
    assert.ok(Object.keys(p.palette).length <= 8);
    assert.ok(new Set(p.grid.flat()).size >= 3);
  }
});
