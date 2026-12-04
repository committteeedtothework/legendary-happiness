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
  }
  frame(s, dt) {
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
    if (this.clip !== name) {
      const next = this.actions.get(name);
      if (next) {
        next.reset();
        next.setLoop(
          ["Hurt", "Defeat"].includes(name) ? T.LoopOnce : T.LoopRepeat,
          Infinity,
        );
        next.clampWhenFinished = true;
        next.play();
        if (this.action) next.crossFadeFrom(this.action, 0.22, false);
        this.action = next;
        this.clip = name;
      }
    }
    this.mixer.update(dt);
    if (this.action) {
      const duration = this.action.getClip().duration;
      this.action.time = ["Hurt", "Defeat"].includes(name)
        ? Math.min(s.age, duration - 0.001)
        : s.time % duration;
      this.mixer.update(0);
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
