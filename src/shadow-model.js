import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { SHADOW_GLB } from "./shadow-model-data.js";
import { compatibleShadowGLB } from "./shadow-materials.js";
import { assetArrayBuffer } from "./asset-source.js";
import { shadowMotion, shadowSkateStroke } from "./shadow-motion.js";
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
        // The supplied bind pose has both lids shut. Rotate its real radial lid
        // controls, retaining eye meshes, skin weights and all source payloads.
        if (/^EyelidBase_.*T\d*_/.test(o.name)) o.rotateZ(-0.55);
        if (/^EyelidBase_.*D\d*_/.test(o.name)) o.rotateZ(0.34);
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
    this.actionTime = 0;
    this.landingAge = 1;
    this.basePosition = this.model.position.clone();
    this.footTargets = {};
    this.lastY = 0;
    this.lastVy = 0;
    this.turn = 0;
    this.blend = 1;
    this.root.updateMatrixWorld(true);
    this.legs = {};
    for (const side of ["L", "R"]) {
      const a = this.byName("Thigh_" + side).getWorldPosition(new T.Vector3()),
        b = this.byName("Calf_" + side).getWorldPosition(new T.Vector3()),
        c = this.byName("Foot_" + side).getWorldPosition(new T.Vector3()),
        toe = this.byName("Toe_" + side).getWorldPosition(new T.Vector3());
      this.legs[side] = {
        upper: a.distanceTo(b),
        lower: b.distanceTo(c),
        rest: this.root.worldToLocal(c.clone()),
        toe: toe.sub(c).normalize(),
      };
      this.footTargets[side] = this.legs[side].rest.clone();
    }
    this.a = new T.Vector3();
    this.b = new T.Vector3();
    this.q = new T.Quaternion();
    this.r = new T.Quaternion();
    const shadow = new T.Mesh(
      new T.CircleGeometry(1.15, 48),
      new T.MeshBasicMaterial({
        color: 0x050812,
        transparent: true,
        opacity: 0.38,
        depthWrite: false,
      }),
    );
    // Soft contact fallback on every quality setting, including graphics 1.
    // Analytic alpha avoids another texture or any change to borrowed maps.
    shadow.material.onBeforeCompile = (shader) => {
      shader.vertexShader =
        "varying vec2 shadowContactUv;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nshadowContactUv = uv;",
        );
      shader.fragmentShader =
        "varying vec2 shadowContactUv;\n" +
        shader.fragmentShader.replace(
          "#include <alphatest_fragment>",
          "diffuseColor.a *= pow(max(0.0, 1.0 - length(shadowContactUv - 0.5) * 2.0), 1.65);\n#include <alphatest_fragment>",
        );
    };
    shadow.material.customProgramCacheKey = () => "shadow-soft-contact-v1";
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.035;
    this.ground = shadow;
  }
  aim(name, child, direction, smooth = true) {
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
    local
      .lerp(new T.Vector3(...direction).normalize(), smooth ? this.blend : 1)
      .normalize();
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
  leg(side, target, toeOut = 0) {
    this.root.updateMatrixWorld(true);
    const hip = this.byName("Thigh_" + side).getWorldPosition(new T.Vector3()),
      data = this.legs[side],
      foot = this.root.localToWorld(target.clone()),
      dir = foot.clone().sub(hip),
      d = Math.min(
        data.upper + data.lower - 0.001,
        Math.max(Math.abs(data.upper - data.lower) + 0.001, dir.length()),
      );
    dir.normalize();
    const pole = new T.Vector3(0, 0, 1).applyQuaternion(
      this.root.getWorldQuaternion(new T.Quaternion()),
    );
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    if (pole.lengthSq() < 0.001)
      pole
        .set(1, 0, 0)
        .applyQuaternion(this.root.getWorldQuaternion(new T.Quaternion()));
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
      "Calf_" + side,
      knee.sub(hip).applyQuaternion(inverse).toArray(),
      false,
    );
    const actual = this.byName("Calf_" + side).getWorldPosition(
      new T.Vector3(),
    );
    this.aim(
      "Calf_" + side,
      "Foot_" + side,
      foot.sub(actual).applyQuaternion(inverse).toArray(),
      false,
    );
    // Yaw the shoe without changing its sole pitch or ankle-to-toe height.
    const angle = (side === "L" ? 1 : -1) * toeOut;
    const toe = data.toe.clone().applyAxisAngle(new T.Vector3(0, 1, 0), angle);
    this.aim("Foot_" + side, "Toe_" + side, toe.toArray(), false);
    this.aim(
      "Toe_" + side,
      "Toe_" + side + "_end",
      [Math.sin(angle), 0, Math.cos(angle)],
      false,
    );
  }
  frame(s, dt = 1 / 60) {
    const p = s.player,
      victory = s.stage === "victory";
    dt = Math.max(0, Math.min(0.05, dt));
    this.blend = 1 - Math.exp(-dt * 22);
    // Simulation actionAge is not reset for every transition (rail, skate, slide).
    // Own the visual clock, without changing combat or saved simulation state.
    if (this.lastAction !== s.action || this.lastStage !== s.stage)
      this.actionTime = 0;
    else this.actionTime += dt;
    if (
      this.lastY > 0.15 &&
      p.y <= 0.15 &&
      !["homing", "grind"].includes(s.action)
    ) {
      this.landingAge = 0;
      this.landingStrength = Math.min(1, Math.max(0.25, -this.lastVy / 12));
    }
    this.landingAge += dt;
    const landing =
      this.landingAge < 0.32
        ? Math.sin((this.landingAge / 0.32) * Math.PI) * this.landingStrength
        : 0;
    if (s.action === "skate" && s.stage !== "victory")
      this.phase += dt * (0.68 + Math.min(19, p.speed || 0) * 0.043);
    const yawDelta =
      this.lastYaw === undefined
        ? 0
        : Math.atan2(
            Math.sin(p.yaw - this.lastYaw),
            Math.cos(p.yaw - this.lastYaw),
          );
    const turn =
      dt > 0 && !victory ? T.MathUtils.clamp(yawDelta / dt / 3, -1, 1) : 0;
    this.turn = T.MathUtils.lerp(this.turn, turn, 1 - Math.exp(-dt * 9));
    const motion = shadowMotion(
      s,
      this.phase,
      this.actionTime,
      landing,
      this.turn,
    );
    this.root.position.set(p.x, p.y, p.z);
    this.root.rotation.set(0, p.yaw, 0);
    if (victory) {
      // coreHit freezes the simulation with Shadow at y=1.8. Settle only the
      // rendered avatar; keep the saved player position/combat state intact.
      const age = s.age || 0;
      this.root.position.y = Math.max(0, p.y - age * 3 - age * age * 6);
      if (Math.hypot(p.x, p.z) > 0.1) {
        const turn = Math.atan2(
          Math.sin(Math.atan2(-p.x, -p.z) - p.yaw),
          Math.cos(Math.atan2(-p.x, -p.z) - p.yaw),
        );
        const t = Math.min(1, age / 0.4);
        this.root.rotation.y += turn * t * t * (3 - 2 * t);
      }
    }
    if (motion.homing && s.homing) {
      const { from, to } = s.homing;
      const flight = new T.Vector3(to.x - from.x, to.y - from.y, to.z - from.z);
      if (flight.lengthSq() > 0.0001)
        this.root.quaternion.setFromUnitVectors(
          new T.Vector3(0, 0, 1),
          flight.normalize(),
        );
    }
    this.spin.rotation.set(0, 0, 0);
    this.root.visible =
      victory || !(s.invulnerable > 0 && Math.floor(s.time * 14) % 2);
    for (const [bone, q, pos] of this.rest) {
      bone.quaternion.copy(q);
      bone.position.copy(pos);
    }
    this.bodyDip = motion.slide
      ? motion.dip
      : T.MathUtils.lerp(this.bodyDip || 0, motion.dip, this.blend);
    this.model.position.copy(this.basePosition);
    this.model.position.y += this.bodyDip;
    this.model.position.x += motion.sway + motion.bank * 0.055;
    this.aim(
      "Spine",
      "Neck",
      [motion.bank * 0.35 - motion.sway * 0.2, 1, motion.lean],
      !motion.slide,
    );
    // Counter the body lean: the eyes stay directed ahead, rather than at the floor.
    this.aim(
      "Head",
      "HeadTop",
      motion.slide
        ? [0, Math.cos(1.8), Math.sin(1.8)]
        : [-motion.bank * 0.08, 1, motion.curl * 0.22 - motion.triumph * 0.06],
      !motion.slide,
    );
    for (const [side, sign] of [
      ["L", 1],
      ["R", -1],
    ]) {
      const stroke = shadowSkateStroke(
        this.phase + (side === "R" ? 0.5 : 0),
        p.speed || 0,
      );
      const target = this.legs[side].rest.clone();
      let toeOut = 0.08;
      // Widen the neutral stance sufficiently for the supplied large air shoes.
      target.x += sign * 0.07;
      if (motion.run) {
        target.x += sign * stroke.outward;
        target.z += stroke.z;
        target.y += stroke.lift;
        toeOut = stroke.toeOut;
      } else if (motion.grind) {
        // Tandem rail stance: both soles over the pipe, one leading the other.
        target.x = sign * 0.075;
        target.z += sign * 0.27;
        toeOut = 0;
      } else if (motion.curl) {
        target.x = sign * 0.18;
        target.y += motion.curl * 0.62;
        target.z += 0.16 + motion.curl * 0.08;
      } else if (victory) {
        target.z += sign * 0.07 * motion.triumph;
        target.x += sign * 0.03 * motion.triumph;
      }
      // The stroke is already continuous. After entry, follow it directly so
      // damping cannot leave the support shoe hovering after its touchdown.
      if (motion.slide || (motion.run && this.actionTime > 0.15))
        this.footTargets[side].copy(target);
      else this.footTargets[side].lerp(target, this.blend);
      this.leg(side, this.footTargets[side], toeOut);
      let upper = [sign * 0.22, -1, 0.04],
        lower = [sign * 0.1, -1, 0.2];
      if (motion.run) {
        const fast = Math.min(1, (p.speed || 0) / 12);
        // The pushing leg drives its own arm forward while the opposite arm
        // trails the loaded glide. Bent elbows keep the silhouette compact.
        upper = [
          sign * (0.34 - stroke.drive * 0.08),
          -0.65,
          -0.18 - fast * 0.12 + stroke.drive * 0.67,
        ];
        lower = [
          -sign * 0.1,
          -0.2 + stroke.drive * 0.35,
          0.6 + stroke.drive * 0.28,
        ];
      } else if (motion.grind) {
        upper = [
          sign,
          -0.18 + sign * Math.sin(this.actionTime * 5) * 0.1,
          -0.12,
        ];
        lower = [sign * 0.8, -0.35, 0.25];
      } else if (motion.curl) {
        upper = [sign * 0.35, -0.45, 0.6];
        lower = [-sign * 0.4, 0.7, 0.5];
      } else if (s.action === "hurt" && !victory) {
        upper = [sign * 0.7, -0.2, -0.6];
        lower = [sign * 0.3, 0.4, 0.7];
      } else if (victory) {
        // Watch the collapse, then fold the arms across the chest. The delayed
        // composed finish is inspired by SA2's result pose, not a hands-up cheer.
        const t = motion.triumph;
        upper = [sign * (0.25 + 0.35 * t), -1, 0.1 * t];
        lower = [sign * (0.1 - 1.1 * t), -1 + 1.35 * t + sign * 0.06 * t, 0.2];
      }
      this.aim("UpperArm_" + side, "ForeArm_" + side, upper, !motion.slide);
      this.aim("ForeArm_" + side, "Hand_" + side, lower, !motion.slide);
      // The model is supplied with splayed straight fingers. Articulate the
      // original finger chains into relaxed gloves / attack fists.
      const grip = motion.curl
        ? 1
        : motion.run
          ? 0.62
          : motion.grind
            ? 0.24
            : victory
              ? 0.24 + motion.triumph * 0.46
              : 0.24;
      for (const finger of ["Index", "Middle", "Ring", "Pinky"])
        for (let joint = 1; joint <= 3; joint++)
          this.byName(finger + joint + "_" + side)?.rotateZ(
            -grip * (joint === 1 ? 0.9 : 1.1),
          );
      this.byName("Thumb2_" + side)?.rotateZ(-grip * 0.65);
      this.byName("Thumb3_" + side)?.rotateZ(-grip * 0.5);
    }
    // Solve in the upright actor frame first, then rotate the tucked skeleton.
    this.spin.rotation.x = motion.roll;
    if (s.action === "hurt" && !victory)
      this.root.rotation.z = Math.sin(this.actionTime * 19) * 0.18;
    this.root.updateMatrixWorld(true);
    this.ground.position.set(p.x, 0.035, p.z);
    const altitude = Math.max(0, this.root.position.y);
    this.ground.scale.set(1 + altitude * 0.1, 0.72 + altitude * 0.08, 1);
    this.ground.material.opacity = 0.29 / (1 + altitude * 0.65);
    this.lastAction = s.action;
    this.lastStage = s.stage;
    this.lastY = p.y;
    this.lastVy = p.vy || 0;
    this.lastYaw = p.yaw;
  }
}
