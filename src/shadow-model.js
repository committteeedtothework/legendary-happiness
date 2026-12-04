import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { SHADOW_GLB } from "./shadow-model-data.js";
import { compatibleShadowGLB } from "./shadow-materials.js";
import { assetArrayBuffer } from "./asset-source.js";
let assetPromise;
export function loadShadowModel() {
  return (assetPromise ||= assetArrayBuffer(SHADOW_GLB)
    .then((bytes) =>
      new GLTFLoader().parseAsync(compatibleShadowGLB(bytes), ""),
    )
    .catch((error) => {
      assetPromise = null;
      throw error;
    }));
}
export class ShadowAvatar {
  constructor(asset, gl, quality = 3) {
    // One encounter instance owns this parsed scene. Dispose without destroying the cached source.
    this.root = new T.Group();
    this.root.name = "Supplied Shadow — Guilherme Navarro";
    this.spin = new T.Group();
    this.spin.position.y = 1.05;
    this.root.add(this.spin);
    this.model = clone(asset.scene);
    this.spin.add(this.model);
    this.model.updateMatrixWorld(true);
    let box = new T.Box3().setFromObject(this.model),
      size = box.getSize(new T.Vector3());
    this.model.scale.multiplyScalar(2.15 / size.y);
    this.model.updateMatrixWorld(true);
    box = new T.Box3().setFromObject(this.model);
    const center = box.getCenter(new T.Vector3());
    this.model.position.add(new T.Vector3(-center.x, -box.min.y, -center.z));
    this.model.position.y -= 1.05;
    this.model.updateMatrixWorld(true);
    this.bones = {};
    this.rest = [];
    this.model.traverse((o) => {
      if (o.isBone) {
        this.bones[o.name] = o;
        this.rest.push([o, o.quaternion.clone(), o.position.clone()]);
      }
      if (o.isMesh) {
        o.userData.sharedShadow = true;
        o.userData.actorMaterialOwned = true;
        o.material = o.material.clone();
        o.material.roughness = o.material.name.includes("ring")
          ? 0.22
          : o.material.name.includes("shoes")
            ? 0.4
            : 0.78;
        if (o.material.map && gl)
          o.material.map.anisotropy = Math.min(
            quality >= 3 ? 8 : 1,
            gl.capabilities.getMaxAnisotropy(),
          );
        o.frustumCulled = false;
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    const names = new Map();
    this.byName = (part) => {
      if (!names.has(part))
        names.set(
          part,
          Object.values(this.bones).find((o) => o.name.startsWith(part + "_")),
        );
      return names.get(part);
    };
    this.poseDirections = new Map();
    this.phase = 0;
    this.blend = 1;
    this.root.updateMatrixWorld(true);
    this.legs = {};
    for (const side of ["L", "R"]) {
      const a = this.byName("Thigh_" + side).getWorldPosition(new T.Vector3()),
        b = this.byName("Knee_" + side).getWorldPosition(new T.Vector3()),
        c = this.byName("Foot_" + side).getWorldPosition(new T.Vector3());
      this.legs[side] = {
        upper: a.distanceTo(b),
        lower: b.distanceTo(c),
        rest: this.root.worldToLocal(c.clone()),
      };
    }
    this.a = new T.Vector3();
    this.b = new T.Vector3();
    this.q = new T.Quaternion();
    this.r = new T.Quaternion();
    const shadow = new T.Mesh(
      new T.CircleGeometry(1.15, 32),
      new T.MeshBasicMaterial({
        color: 0x050812,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.035;
    this.ground = shadow;
  }
  aim(name, child, direction) {
    const bone = this.byName(name),
      tip = this.byName(child);
    if (!bone || !tip) return;
    this.root.updateMatrixWorld(true);
    bone.getWorldPosition(this.a);
    tip.getWorldPosition(this.b);
    this.b.sub(this.a).normalize();
    if (!this.poseDirections.has(name))
      this.poseDirections.set(name, new T.Vector3(...direction).normalize());
    const local = this.poseDirections.get(name);
    local.lerp(new T.Vector3(...direction).normalize(), this.blend).normalize();
    const wanted = local
      .clone()
      .applyQuaternion(this.root.getWorldQuaternion(new T.Quaternion()));
    this.q.setFromUnitVectors(this.b, wanted);
    bone.getWorldQuaternion(this.r);
    this.q.multiply(this.r);
    bone.parent.getWorldQuaternion(this.r).invert();
    bone.quaternion.copy(this.r.multiply(this.q));
    bone.updateMatrixWorld(true);
  }
  leg(side, target) {
    this.root.updateMatrixWorld(true);
    const hip = this.byName("Thigh_" + side).getWorldPosition(new T.Vector3()),
      data = this.legs[side],
      foot = this.root.localToWorld(target.clone()),
      dir = foot.clone().sub(hip),
      d = Math.min(
        data.upper + data.lower - 0.001,
        Math.max(0.001, dir.length()),
      );
    dir.normalize();
    const pole = new T.Vector3(0, 0, 1).applyQuaternion(
      this.root.getWorldQuaternion(new T.Quaternion()),
    );
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const along =
        (data.upper * data.upper - data.lower * data.lower + d * d) / (2 * d),
      height = Math.sqrt(Math.max(0, data.upper * data.upper - along * along)),
      knee = hip
        .clone()
        .addScaledVector(dir, along)
        .addScaledVector(pole, height),
      inverse = this.root.getWorldQuaternion(new T.Quaternion()).invert();
    this.aim(
      "Thigh_" + side,
      "Knee_" + side,
      knee.sub(hip).applyQuaternion(inverse).toArray(),
    );
    const actual = this.byName("Knee_" + side).getWorldPosition(
      new T.Vector3(),
    );
    this.aim(
      "Knee_" + side,
      "Foot_" + side,
      foot.sub(actual).applyQuaternion(inverse).toArray(),
    );
    this.aim("Foot_" + side, "Toe_" + side, [0, -0.08, 1]);
  }
  frame(s, dt = 1 / 60) {
    const p = s.player,
      run = s.action === "skate",
      phase = (this.phase += dt * (3 + p.speed * 0.65)),
      swing = Math.sin(phase);
    this.blend = 1 - Math.exp(-dt * 18);
    this.root.position.set(p.x, p.y, p.z);
    this.root.rotation.set(0, p.yaw, 0);
    this.spin.rotation.set(0, 0, 0);
    this.root.visible = !(s.invulnerable > 0 && Math.floor(s.time * 14) % 2);
    for (const [bone, q, pos] of this.rest) {
      bone.quaternion.copy(q);
      bone.position.copy(pos);
    }
    const crouch = s.action === "slide",
      jump = ["jump", "homing"].includes(s.action),
      victory = s.stage === "victory",
      grind = s.action === "grind";
    this.model.position.y -= this.lastDip || 0;
    const dip = crouch ? -0.32 : run ? -0.09 + Math.abs(swing) * 0.025 : 0;
    this.model.position.y += dip;
    this.lastDip = dip;
    if (run || crouch || grind)
      this.aim("Spine", "Neck", [0, 1, crouch ? 0.7 : grind ? 0.18 : 0.3]);
    for (const [side, sign] of [
      ["L", 1],
      ["R", -1],
    ]) {
      const step = run ? swing * sign : 0;
      const target = this.legs[side].rest.clone();
      target.x += sign * 0.06;
      target.z += run ? step * 0.22 : jump ? 0.23 : grind ? sign * 0.12 : 0;
      target.y += jump ? 0.18 : run ? Math.max(0, step) * 0.07 : 0;
      this.leg(side, target);
      this.aim("UpperArm_" + side, "ForeArm_" + side, [
        sign * (victory ? 0.7 : grind ? 0.95 : 0.3),
        victory ? 0.7 : grind ? -0.1 : -0.8,
        run ? -0.7 - step * 0.35 : jump ? -0.3 : grind ? 0.2 : 0,
      ]);
      this.aim("ForeArm_" + side, "Hand_" + side, [
        sign * 0.18,
        -0.7,
        run ? 0.4 : jump ? 0.8 : 0.1,
      ]);
    }
    if (s.action === "homing") this.spin.rotation.x = -s.actionAge * 23;
    if (s.action === "hurt")
      this.root.rotation.z = Math.sin(s.actionAge * 19) * 0.18;
    this.root.updateMatrixWorld(true);
    this.ground.position.set(p.x, 0.035, p.z);
    this.ground.material.opacity = 0.16 / Math.max(1, p.y * 0.3);
  }
}
