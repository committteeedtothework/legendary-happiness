import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { assetArrayBuffer } from "./asset-source.js";
import { BIOLIZARD_GLB } from "./biolizard-model-data.js";
let prepared;
export function loadBiolizardModel() {
  return (prepared ||= assetArrayBuffer(BIOLIZARD_GLB)
    .then((b) => new GLTFLoader().parseAsync(b, ""))
    .catch((e) => {
      prepared = null;
      throw e;
    }));
}
export class BiolizardActor {
  constructor(asset, gl, quality = 3) {
    this.root = new T.Group();
    this.root.name = "Supplied Biolizard — sebyseb, articulated";
    this.model = clone(asset.scene);
    this.root.add(this.model);
    this.bones = {};
    this.coreMaterials = [];
    this.model.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (!o.isMesh) return;
      o.userData.sharedBiolizard = true;
      o.userData.actorMaterialOwned = true;
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
      o.material = o.material.clone();
      const m = o.material;
      m.roughness = /003[6-9]/.test(m.name) ? 0.35 : 0.82;
      m.metalness = /003[6-8]/.test(m.name) ? 0.42 : 0.02;
      if (m.map)
        m.map.anisotropy = Math.min(
          quality >= 3 ? 8 : 1,
          gl.capabilities.getMaxAnisotropy(),
        );
      if (m.name.startsWith("Tex_0039")) {
        m.emissive.set(0xff344e);
        m.emissiveMap = m.map;
        m.emissiveIntensity = 0.65;
        this.coreMaterials.push(m);
      }
    });
    this.mixer = new T.AnimationMixer(this.model);
    this.actions = new Map(
      asset.animations.map((c) => [c.name, this.mixer.clipAction(c)]),
    );
    for (const [name, action] of this.actions) {
      action.setLoop(
        ["Hurt", "Defeat"].includes(name) ? T.LoopOnce : T.LoopRepeat,
        Infinity,
      );
      action.clampWhenFinished = true;
      action.play();
    }
    this.layerBase = new Map(
      ["Jaw", "Neck", "Head", "Body", "LifeSupport"]
        .filter((name) => this.bones[name])
        .map((name) => [this.bones[name], this.bones[name].quaternion.clone()]),
    );
  }
  frame(s, dt) {
    // Three may skip a property write when its sampled value is unchanged.
    // Restore the unlayered rotations before sampling, including paused frames.
    for (const [bone, rotation] of this.layerBase)
      bone.quaternion.copy(rotation);
    this.root.rotation.y = s.bossYaw;
    const name =
      s.stage === "victory"
        ? "Defeat"
        : s.stage === "hit"
          ? "Hurt"
          : s.stage === "chase"
            ? "Chase"
            : s.stage === "barrage"
              ? "Barrage"
              : ["exposed", "eggs", "gravity"].includes(s.stage)
                ? "Exposed"
                : "Idle";
    // Sample from session clocks, including the entry blend. Neither pause nor
    // checkpoint restore depends on mixer history or the render frame rate.
    const entry = T.MathUtils.smoothstep(s.age, 0, 0.22);
    for (const [clip, action] of this.actions) {
      const duration = action.getClip().duration;
      action.enabled = clip === name || clip === "Idle";
      action.setEffectiveWeight(
        clip === name ? (name === "Idle" ? 1 : entry) : 1 - entry,
      );
      action.time = ["Hurt", "Defeat"].includes(clip)
        ? Math.min(s.age, duration)
        : s.time % duration;
    }
    this.clip = name;
    this.action = this.actions.get(name);
    this.mixer.update(0);
    for (const [bone, rotation] of this.layerBase)
      rotation.copy(bone.quaternion);
    if (["barrage", "gravity"].includes(s.stage)) {
      const charge = s.volley
        ? T.MathUtils.smoothstep(s.volley.age, 0, 0.72)
        : 0;
      // Projectiles carry their simulation age across checkpoint restore. A
      // volley contains many orbs; the youngest age represents one launch.
      const launchAge =
        s.shot > 0
          ? Math.min(Infinity, ...(s.projectiles || []).map((q) => q.age))
          : Infinity;
      const recoil = Number.isFinite(launchAge)
        ? Math.sin(Math.PI * T.MathUtils.clamp(launchAge / 0.25, 0, 1)) ** 2
        : 0;
      const pitch = s.volley?.high ? -1 : 1;
      // These are bone-local axes, shared with the Blender authoring rig.
      const add = (bone, axis, value) => {
        if (this.bones[bone]) this.bones[bone].rotation[axis] += value;
      };
      add("Jaw", "x", charge * 0.26 + recoil * 0.1);
      add("Neck", "x", -charge * 0.045 - recoil * 0.075);
      add("Head", "x", charge * (0.025 + pitch * 0.025) - recoil * 0.11);
      add("Body", "x", -charge * 0.006 - recoil * 0.012);
      add("LifeSupport", "x", recoil * 0.018);
    }
    for (const m of this.coreMaterials)
      m.emissiveIntensity =
        s.stage === "victory"
          ? 0.35 * Math.max(0, 1 - s.age / 4.8)
          : ["exposed", "eggs", "gravity"].includes(s.stage)
            ? 1.4 + Math.sin(s.time * 7) * 0.35
            : 0.35;
  }
}
