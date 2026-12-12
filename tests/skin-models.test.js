import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as THREE from "three";
import { SKINS, armAppearanceFor } from "../src/skins.js";
import { decodeWardrobe, importedSkinPixel } from "../src/wardrobe-png.js";
import { skinPartTexture } from "../src/skin-art.js";
import {
  createPlayerModel,
  animatePlayerModel,
  PLAYER_PROPORTIONS as P,
} from "../src/player-model.js";
import { createHandRig, applyHandAppearance } from "../src/first-person.js";
import { disposeSkinModel } from "../src/skin-preview.js";
const size = (m) => {
  m.geometry.computeBoundingBox();
  return m.geometry.boundingBox.getSize(new THREE.Vector3()).toArray();
};
test("all eleven costumes share classic 32-pixel proportions, contact at shoulders/hips and a 1.8-unit silhouette", () => {
  assert.equal(
    Object.values(SKINS).filter((skin) => !skin.collection).length,
    11,
  );
  for (const id of Object.keys(SKINS)) {
    const m = createPlayerModel(id),
      u = m.userData;
    assert.deepEqual(size(u.head.children[0]), P.head.map(Math.fround));
    assert.deepEqual(size(u.body), P.body.map(Math.fround));
    for (const leg of u.legs)
      assert.deepEqual(size(leg.children[0]), P.leg.map(Math.fround));
    const b = new THREE.Box3().setFromObject(m);
    assert.ok(Math.abs(b.max.y - 1.8) < 1e-6, id);
    assert.ok(Math.abs(b.min.y) < 1e-6, id);
    assert.equal(u.arms[0].position.y, u.head.position.y);
    assert.ok(
      Math.abs(Math.abs(u.arms[0].position.x) - 0.225 / 2 - 0.45 / 2) < 1e-9,
    );
    let meshes = 0;
    m.traverse((o) => {
      if (o.isMesh) meshes++;
    });
    assert.ok(meshes <= 20, `${id}: ${meshes} batches`);
    disposeSkinModel(m);
  }
});
test("every skin has distinct original pixel faces/costumes; all six face UVs stay within their own nearest-filtered strip", () => {
  const heads = new Set(),
    bodies = new Set();
  for (const id of Object.keys(SKINS).filter((id) => !SKINS[id].collection)) {
    const m = createPlayerModel(id);
    for (const [part, set] of [
      ["head", heads],
      ["body", bodies],
    ])
      set.add(
        createHash("sha256")
          .update(skinPartTexture(id, part).image.data)
          .digest("hex"),
      );
    m.traverse((o) => {
      if (!o.material?.map?.userData.rects) return;
      const tex = o.material.map,
        { width, height } = tex.image,
        uv = o.geometry.attributes.uv;
      assert.equal(tex.magFilter, THREE.NearestFilter);
      assert.equal(tex.generateMipmaps, false);
      tex.userData.rects.forEach(([x, y, w, h], face) => {
        for (let n = face * 4; n < face * 4 + 4; n++) {
          assert.ok(uv.getX(n) > x / width && uv.getX(n) < (x + w) / width);
          assert.ok(
            uv.getY(n) > 1 - (y + h) / height && uv.getY(n) < 1 - y / height,
          );
        }
      });
    });
    disposeSkinModel(m);
  }
  assert.equal(heads.size, 11);
  assert.equal(bodies.size, 11);
});
test("first-person sleeve/hand texels and colors match the selected world rig and survive wardrobe disposal", () => {
  for (const id of Object.keys(SKINS)) {
    const rig = createHandRig();
    applyHandAppearance(rig, armAppearanceFor(id));
    const m = createPlayerModel(id),
      u = m.userData;
    assert.equal(rig.skin.map, u.forearms[1].children[1].material.map);
    assert.equal(rig.sleeve.map, u.arms[1].children[0].material.map);
    assert.ok(rig.skin.color.equals(u.forearms[1].children[1].material.color));
    let disposed = false;
    rig.skin.map.addEventListener("dispose", () => (disposed = true));
    disposeSkinModel(m);
    assert.equal(disposed, false);
    const replacement = createPlayerModel(id);
    assert.equal(
      replacement.userData.arms[1].children[0].material.map,
      rig.sleeve.map,
    );
    disposeSkinModel(replacement);
    disposeSkinModel(rig.root);
  }
});
test("updated armor and both pistol grips remain connected through running, crouching, swimming and combat without changing simulation state", () => {
  for (const id of Object.keys(SKINS))
    for (const held of [
      "stone",
      "iron_sword",
      "devin_sword",
      "matthew_dual_pistols",
    ]) {
      const m = createPlayerModel(
          id,
          [
            { id: "diamond_helmet" },
            { id: "diamond_chestplate" },
            { id: "diamond_leggings" },
            { id: "diamond_boots" },
          ],
          held,
          { texture: new THREE.Texture() },
        ),
        u = m.userData;
      for (const mode of [
        { onGround: true },
        { onGround: true, crouching: true },
        { inWater: true, onGround: false },
      ]) {
        const p = { pitch: 0.3, yaw: 0, vy: 0, ...mode },
          before = JSON.stringify(p);
        for (let n = 0; n < 15; n++)
          animatePlayerModel(m, p, 1 / 30, true, 0.7, "attack", 0.12);
        assert.equal(JSON.stringify(p), before);
        m.updateMatrixWorld(true);
        for (const o of [
          u.grip,
          ...(held === "matthew_dual_pistols" ? [u.leftGrip] : []),
        ]) {
          const elbow = o.parent,
            palm = elbow.children[1];
          assert.ok(
            o
              .getWorldPosition(new THREE.Vector3())
              .distanceTo(palm.getWorldPosition(new THREE.Vector3())) < 0.1,
          );
        }
        m.traverse((o) =>
          assert.ok(o.matrixWorld.elements.every(Number.isFinite)),
        );
      }
      disposeSkinModel(m);
    }
});

test("the sneak pose eases into a forward lean, keeps the feet grounded, and restores the upright rig", () => {
  for (const held of [undefined, "matthew_dual_pistols"]) {
    const model = createPlayerModel("devin", [], held);
    const u = model.userData;
    const player = { onGround: true, pitch: 0.19, crouching: false, vy: 0 };
    animatePlayerModel(model, player, 1 / 60, false);
    model.updateMatrixWorld(true);
    const original = u.head.getWorldPosition(new THREE.Vector3());
    player.crouching = true;
    animatePlayerModel(model, player, 1 / 60, false);
    assert(u.pelvis.rotation.x < 0 && u.pelvis.rotation.x > -0.2);
    for (let i = 0; i < 30; i++)
      animatePlayerModel(model, player, 1 / 60, false);
    model.updateMatrixWorld(true);
    const joint = u.head.getWorldPosition(new THREE.Vector3());
    assert(joint.y < original.y - 0.1 && joint.z < original.z - 0.15);
    assert(
      Math.abs(u.legs[0].position.y - 0.675 * Math.cos(u.legs[0].rotation.x)) <
        0.005,
    );
    assert(Math.abs(u.rig.rotation.x) < 0.001);
    assert(
      Math.abs(u.head.rotation.x + u.pelvis.rotation.x - player.pitch) < 0.001,
    );
    player.crouching = false;
    for (let i = 0; i < 40; i++)
      animatePlayerModel(model, player, 1 / 60, false);
    assert(Math.abs(u.pelvis.rotation.x) < 0.001);
    assert(Math.abs(u.legs[0].position.y - 0.675) < 0.001);
    disposeSkinModel(model);
  }
});

test("imported skins use the corresponding arm and preserve offhand texture orientation", () => {
  for (const [height, slim, id] of [
    [64, false, "custom-12887654"],
    [64, true, "custom-12387654"],
    [32, false, "custom-12345644"],
  ]) {
    const pixels = new Uint8Array(64 * height * 4);
    const arm = slim ? 3 : 4;
    for (let row = 0; row < 12; row++)
      for (let x = 0; x < arm; x++) {
        pixels.set([40 + x, 30, 10, 255], 4 * ((20 + row) * 64 + 44 + x));
        if (height === 64)
          pixels.set([140 + x, 30, 10, 255], 4 * ((52 + row) * 64 + 36 + x));
      }
    decodeWardrobe({
      imports: [{ id, name: "Asymmetric skin", height, slim, data: Buffer.from(pixels).toString("base64") }],
    }, SKINS);
    try {
      const model = createPlayerModel(id);
      const right = createHandRig(), left = createHandRig();
      left.root.scale.x = -1;
      const look = armAppearanceFor(id);
      assert.equal(look.id, id);
      applyHandAppearance(right, look);
      applyHandAppearance(left, look);
      assert.equal(right.skin.map, model.userData.forearms[1].children[1].material.map);
      assert.equal(left.skin.map, model.userData.forearms[0].children[1].material.map);
      assert.equal(right.cuff.geometry.parameters.width, slim ? 0.12 : 0.16);
      assert.equal(left.forearm.geometry.parameters.width, slim ? 0.12 : 0.16);
      const map = left.skin.map, uv = left.forearm.geometry.attributes.uv;
      const offhandR = height === 64 ? 140 : 40 + arm - 1;
      assert.equal(importedSkinPixel(SKINS[id],"arm",5,0,10,1), "#281e0a");
      assert.equal(importedSkinPixel(SKINS[id],"arm",5,0,10,-1), `#${offhandR.toString(16)}1e0a`);
      const insideFace = map.userData.rects[1];
      assert.ok(uv.getX(0) > insideFace[0] / map.image.width);
      assert.ok(uv.getX(0) < (insideFace[0]+insideFace[2]) / map.image.width);
      assert.ok(uv.getX(20) > uv.getX(21), "front texels compensate for the mirrored hand rig");
      disposeSkinModel(model);
      disposeSkinModel(right.root);
      disposeSkinModel(left.root);
    } finally {
      delete SKINS[id];
    }
  }
});
