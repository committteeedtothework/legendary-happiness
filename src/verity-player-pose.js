import * as T from "three";
import { skinBoxGeometry } from "./skin-art.js";
import { armorMesh } from "./armor-models.js";
import { verityChoreography } from "./verity-choreography.js";
import { verityDanceDuration, VERITY } from "./verity-simulation.js";

const down = new T.Vector3(0, -1, 0);
const hipHeight = 0.675,
  shoulderHeight = 1.35,
  shoulderWidth = 0.3375;
const rotation = ([x, y, z]) =>
  new T.Quaternion().setFromEuler(new T.Euler(-x, -y, z));
const around = (point, quaternion) =>
  new T.Matrix4()
    .makeTranslation(...point)
    .multiply(new T.Matrix4().makeRotationFromQuaternion(quaternion))
    .multiply(new T.Matrix4().makeTranslation(...point.map((v) => -v)));

function solveLimb(anchor, target, pole, first, second) {
  const axis = target.clone().sub(anchor);
  const distance = T.MathUtils.clamp(
    axis.length(),
    Math.abs(first - second) + 0.002,
    first + second - 0.002,
  );
  axis.normalize();
  const along =
    (first * first - second * second + distance * distance) / (2 * distance);
  const outward = pole
    .clone()
    .addScaledVector(axis, -pole.dot(axis))
    .normalize();
  const joint = anchor
    .clone()
    .addScaledVector(axis, along)
    .addScaledVector(
      outward,
      Math.sqrt(Math.max(0, first * first - along * along)),
    );
  return {
    upper: new T.Quaternion().setFromUnitVectors(
      down,
      joint.clone().sub(anchor).normalize(),
    ),
    lower: new T.Quaternion().setFromUnitVectors(
      down,
      target.clone().sub(joint).normalize(),
    ),
  };
}

function ensureRig(model) {
  const u = model.userData;
  if (u.verityRig) return u.verityRig;
  const objects = [
    u.rig,
    u.body,
    u.head,
    ...u.arms,
    ...u.legs,
    ...u.forearms,
    ...u.forearms.map((arm) =>
      arm.children.find((m) => m.name === "skin-hand"),
    ),
  ].filter(Boolean);
  const rest = new Map(
    objects.map((object) => [
      object,
      {
        position: object.position.clone(),
        quaternion: object.quaternion.clone(),
      },
    ]),
  );
  const feet = u.legs.map((leg, i) => {
    // The ordinary player mesh and its armor are unchanged. These articulated
    // pieces are created only for the encounter and hidden on return to play.
    const originals = leg.children.map((object) => ({
      object,
      visible: object.visible,
    }));
    const skin = originals.find(
      ({ object }) => object.userData?.skinPart === "leg",
    ).object;
    const parts = new T.Group();
    parts.name = "Verity articulated leg";
    leg.add(parts);
    const add = (parent, size, position, rows) => {
      const mesh = new T.Mesh(
        skinBoxGeometry(size, skin.material.map, rows),
        skin.material,
      );
      mesh.position.set(...position);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.name = "dance-skin-leg";
      parent.add(mesh);
      return mesh;
    };
    add(parts, [0.225, 0.3375, 0.225], [0, -0.16875, 0], [0, 6]);
    const shin = new T.Group();
    shin.position.y = -0.3375;
    parts.add(shin);
    add(shin, [0.225, 0.225, 0.225], [0, -0.1125, 0], [6, 10]);
    const ankle = new T.Group();
    ankle.position.y = -0.225;
    shin.add(ankle);
    add(ankle, [0.225, 0.1125, 0.225], [0, -0.05625, 0], [10, 12]);
    for (const { object } of originals) {
      const id = object.userData.armor;
      if (!id) continue;
      const side = i ? 1 : -1;
      if (object.userData.sourceRows?.[0] === 0) {
        parts.add(
          armorMesh(
            id,
            "leg",
            [0.242, 0.3375, 0.256],
            [side * 0.0125, -0.16875, 0],
            [0, 6],
          ),
        );
        shin.add(
          armorMesh(
            id,
            "leg",
            [0.242, 0.140625, 0.256],
            [side * 0.0125, -0.0703125, 0],
            [6, 8.5],
          ),
        );
      } else {
        shin.add(
          armorMesh(
            id,
            "leg",
            [0.248, 0.106875, 0.28],
            [side * 0.0155, -0.1715625, -0.012],
            [8.1, 10],
          ),
        );
        ankle.add(
          armorMesh(
            id,
            "leg",
            [0.248, 0.1125, 0.28],
            [side * 0.0155, -0.05625, -0.012],
            [10, 12],
          ),
        );
      }
    }
    return { parts, shin, ankle, originals };
  });
  return (u.verityRig = {
    rest,
    feet,
    grips: [u.grip, u.leftGrip]
      .filter(Boolean)
      .map((object) => ({ object, visible: object.visible })),
  });
}

export function applyVerityPlayerPose(model, dance) {
  if (!dance || !model) return;
  const u = model.userData;
  if (!u.rig || !u.arms || !u.legs || !u.forearms) return;
  const data = ensureRig(model);
  const songTime =
    (dance.time || 0) + (dance.choreography === 1 ? VERITY.arrival : 0);
  let pose = verityChoreography(songTime, "player");
  if (dance.phase === "arrival") {
    pose = verityChoreography(0, "player");
  } else if (dance.phase === "bow") {
    pose = verityChoreography(140.8058, "player");
    pose.torso[0] =
      0.42 *
      Math.sin(
        Math.min(1, Math.max(0, dance.time - verityDanceDuration(dance)) / 3) *
          Math.PI,
      );
  }
  const torsoQ = rotation(pose.torso);
  const torso = around([0, hipHeight, 0], torsoQ);
  const rigMatrix = around([0, 0.06, 0], rotation([pose.lean, 0, 0]))
    .multiply(
      new T.Matrix4().makeTranslation(
        pose.root[0] * hipHeight,
        pose.root[1] * hipHeight,
        -pose.root[2] * hipHeight,
      ),
    )
    .multiply(around([0, hipHeight, 0], rotation(pose.hips)));
  rigMatrix.decompose(u.rig.position, u.rig.quaternion, u.rig.scale);
  const inverseRig = rigMatrix.clone().invert();
  for (const object of [u.body, u.head, ...u.arms]) {
    object.position.copy(data.rest.get(object).position).applyMatrix4(torso);
  }
  u.body.quaternion.copy(torsoQ);
  u.head.quaternion.copy(torsoQ).multiply(rotation(pose.head));
  u.arms.forEach((arm, i) => {
    const hand = pose.hands[i],
      side = i ? 1 : -1;
    const target = new T.Vector3(
      hand[0] * shoulderWidth,
      hipHeight + hand[1] * (shoulderHeight - hipHeight),
      -hand[2] * 0.675,
    ).applyMatrix4(torso);
    const solved = solveLimb(
      arm.position,
      target,
      new T.Vector3(side, 0, 0.2),
      0.3,
      0.375,
    );
    arm.quaternion.copy(solved.upper);
    u.forearms[i].quaternion.copy(solved.upper).invert().multiply(solved.lower);
    const palm = u.forearms[i].children.find((m) => m.name === "skin-hand");
    if (palm) {
      const vector = pose.palms[i];
      const direction = new T.Vector3(vector[0], vector[1], -vector[2])
        .normalize()
        .applyQuaternion(torsoQ);
      const desired = new T.Quaternion().setFromUnitVectors(down, direction);
      palm.quaternion.copy(solved.lower).invert().multiply(desired);
      const pivot = new T.Vector3(0, -0.195, 0);
      palm.position
        .copy(data.rest.get(palm).position)
        .sub(pivot)
        .applyQuaternion(palm.quaternion)
        .add(pivot);
    }
  });
  u.legs.forEach((leg, i) => {
    const part = data.feet[i],
      foot = pose.feet[i];
    for (const { object } of part.originals) object.visible = false;
    part.parts.visible = true;
    const ankle = new T.Vector3(
      foot[0] * 0.1125,
      0.1125 + Math.max(0, foot[1]) * hipHeight,
      -foot[2] * hipHeight,
    ).applyMatrix4(inverseRig);
    const solved = solveLimb(
      leg.position,
      ankle,
      new T.Vector3(i ? 0.15 : -0.15, 0, -1),
      0.3375,
      0.225,
    );
    leg.quaternion.copy(solved.upper);
    part.shin.quaternion.copy(solved.upper).invert().multiply(solved.lower);
    const planted = rotation([pose.footPitch[i], 0, 0]);
    part.ankle.quaternion
      .copy(solved.lower)
      .invert()
      .multiply(u.rig.quaternion.clone().invert())
      .multiply(planted);
  });
  for (const { object } of data.grips) object.visible = false;
  u.verityPose = true;
}

export function restoreVerityPlayerPose(model) {
  const u = model?.userData,
    data = u?.verityRig;
  if (!data || !u.verityPose) return;
  for (const [object, rest] of data.rest) {
    object.position.copy(rest.position);
    object.quaternion.copy(rest.quaternion);
  }
  u.rig.scale.setScalar(1);
  for (const part of data.feet) {
    part.parts.visible = false;
    for (const { object, visible } of part.originals) object.visible = visible;
  }
  for (const { object, visible } of data.grips) object.visible = visible;
  u.verityPose = false;
}
