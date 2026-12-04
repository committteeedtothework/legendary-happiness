import test from "node:test";
import assert from "node:assert/strict";
import { BLOCKS, B } from "../src/data.js";
import {
  placementMaterial,
  placementProfile,
  placementSamples,
  placementBuffers,
} from "../src/block-placement-audio.js";
import { placeEdition } from "../src/edition-interactions.js";
import { World } from "../src/world.js";
import { Inventory } from "../src/inventory.js";
import { createHash } from "node:crypto";
test("every block/state has a defined material and texture/shape variants share their base identity", () => {
  for (const b of BLOCKS) assert.ok(placementProfile(b).material, b.key);
  for (const [a, b] of [
    ["red_wool", "blue_wool"],
    ["oak_stairs", "planks"],
    ["oxidized_copper", "copper_block"],
    ["mossy_stone_bricks", "stone"],
    ["black_concrete", "white_concrete"],
    ["red_stained_glass", "glass"],
  ])
    assert.equal(placementMaterial(a), placementMaterial(b), a);
  for(const [key,family] of [["torch","wood"],["allium","foliage"],["hay_bale","foliage"],["turtle_egg_1_0","ceramic"],["tinted_glass","glass"],["tnt","soft"]]) assert.equal(placementProfile(key).family,family,key);
  assert.ok(new Set(BLOCKS.map(placementMaterial)).size > 150);
});
test("distinct materials have distinct clear full-rate PCM with smooth endpoints and bounded levels", () => {
  for (const rate of [22050, 44100, 48000]) {
    const hashes = new Set();
    for (const key of [
      "stone",
      "planks",
      "glass",
      "wool",
      "snow",
      "sand",
      "gravel",
      "iron_block",
      "copper_block",
      "granite",
      "diorite",
      "amethyst_block",
      "time_machine",
    ]) {
      const a = placementSamples(key, rate);
      assert.ok(a.length >= rate * 0.25);
      assert.equal(Math.abs(a[0]), 0);
      assert.equal(Math.abs(a.at(-1)), 0);
      let energy = 0,
        peak = 0;
      for (const n of a) {
        assert.ok(Number.isFinite(n));
        energy += n * n;
        peak = Math.max(peak, Math.abs(n));
      }
      assert.ok(peak < 0.8);
      assert.ok(Math.sqrt(energy / a.length) > 0.018, key);
      hashes.add(
        createHash("sha256").update(Buffer.from(a.buffer)).digest("hex"),
      );
    }
    assert.equal(hashes.size, 13);
  }
});
test("placement buffers are lazy and never reuse the old generic Foley getter", () => {
  let allocations = 0;
  const context = {
      sampleRate: 48000,
      createBuffer(c, n) {
        allocations++;
        return { getChannelData: () => new Float32Array(n) };
      },
    },
    bank = { "place:stone": ["old muffled sound"] };
  const key = placementBuffers(context, bank, "stone");
  assert.equal(allocations, 4);
  assert.equal(key, "block-place:stone");
  assert.notEqual(bank[key][0], bank["place:stone"][0]);
  placementBuffers(context, bank, "stone");
  assert.equal(allocations, 4);
});
test("shaped placement reports its actual base material and point exactly once", () => {
  const w = new World("sound test");
  w.set(0, 199, 0, B.stone);
  w.set(0, 200, 0, B.air);
  const sounds = [];
  const inv = new Inventory();
  inv.slots[0] = { id: "red_wool", count: 4 };
  const g = {
    world: w,
    inventory: inv,
    target: {
      x: 0,
      y: 199,
      z: 0,
      id: B.stone,
      normal: { x: 0, y: 1, z: 0 },
      distance: 3,
    },
    mode: "survival",
    player: { x: 3, y: 200, z: 3, yaw: 0, pitch: 0, health: 20 },
    entities: [],
    renderer: { action() {} },
    ui: { updateHotbar() {} },
    audio: {
      world(game, type, point, surface) {
        sounds.push({ type, point, surface });
      },
    },
  };
  assert.equal(placeEdition(g), true);
  assert.equal(w.get(0, 200, 0), B.red_wool);
  assert.equal(sounds.length, 1);
  assert.equal(sounds[0].surface, "red_wool");
  assert.deepEqual(sounds[0].point, { x: 0, y: 200, z: 0 });
});
