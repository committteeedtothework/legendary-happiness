import test from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {
  verityChoreography,
  VERITY_CHOREOGRAPHY,
} from "../src/verity-choreography.js";
import {
  applyVerityPlayerPose,
  restoreVerityPlayerPose,
} from "../src/verity-player-pose.js";
import { createPlayerModel } from "../src/player-model.js";

test("the video timeline uses the measured tempo and distinct filmed gestures through the ending", () => {
  assert.equal(VERITY_CHOREOGRAPHY.bpm, 104);
  assert.equal(VERITY_CHOREOGRAPHY.audioOffset, 0.08);
  const hat = verityChoreography(1, "lord"),
    shuffle = verityChoreography(42, "lord");
  const core = verityChoreography(70, "lord"),
    finish = verityChoreography(138, "lord");
  assert.equal(hat.cane, 1);
  assert.equal(shuffle.cane, 1);
  assert.equal(core.cane, 0);
  assert.ok(finish.hands[1][0] > 1.5);
  assert.ok(verityChoreography(14.7, "player").root[1] < -0.3);
  assert.ok(verityChoreography(46, "lord").lean > 0.35);
  assert.ok(verityChoreography(8.2, "lord").hips[1] > Math.PI);
  assert.deepEqual(verityChoreography(-1), verityChoreography(0));
  assert.deepEqual(
    verityChoreography(999),
    verityChoreography(VERITY_CHOREOGRAPHY.duration),
  );
});

test("retargeted knees, feet, wrists, skins and armor stay finite and restore exactly without affecting ordinary draw calls", () => {
  for (const skin of ["steve", "dante", "astronaut"]) {
    const equipment = ["helmet", "chestplate", "leggings", "boots"].map(
      (part) => ({ id: "iron_" + part, count: 1 }),
    );
    const model = createPlayerModel(skin, equipment, "diamond_sword");
    const u = model.userData;
    const original = new Map();
    model.traverse((object) =>
      original.set(object, {
        position: object.position.clone(),
        quaternion: object.quaternion.clone(),
        visible: object.visible,
      }),
    );
    let meshes = 0;
    model.traverseVisible((object) => {
      if (object.isMesh) meshes++;
    });
    let allocated;
    for (const time of [0, 5, 14.7, 23, 33, 38, 46, 57, 70, 90, 120, 138]) {
      applyVerityPlayerPose(model, { phase: "dance", choreography: 2, time });
      model.updateMatrixWorld(true);
      model.traverse((object) =>
        assert.ok(
          object.matrixWorld.elements.every(Number.isFinite),
          object.name,
        ),
      );
      const size = new T.Box3().setFromObject(model).getSize(new T.Vector3());
      assert.ok(size.x < 3 && size.y < 3 && size.z < 3);
      assert.equal(u.grip.visible, false);
      for (const leg of u.verityRig.feet) assert.equal(leg.parts.visible, true);
      const count = [];
      model.traverse((object) => count.push(object));
      if (allocated === undefined) allocated = count.length;
      else
        assert.equal(
          count.length,
          allocated,
          "reusing the rig must not allocate more meshes",
        );
    }
    restoreVerityPlayerPose(model);
    for (const [object, rest] of original) {
      assert.equal(object.visible, rest.visible, object.name);
      assert.ok(object.position.distanceTo(rest.position) < 1e-9, object.name);
      assert.ok(object.quaternion.angleTo(rest.quaternion) < 1e-7, object.name);
    }
    let after = 0;
    model.traverseVisible((object) => {
      if (object.isMesh) after++;
    });
    assert.equal(after, meshes);
    assert.equal(u.armor.length, 11);
  }
});
