import * as T from "three";
import { pixelCreatureMaterial, pixelCreatureBox } from "./pixel-creatures.js";
import { celestialMaterial } from "./sky-effects.js";
import { HEAVEN_JESUS } from "./heaven-terrain.js";
import { SKY_DURATION } from "./heaven.js";
export function createJesus({ sky = false } = {}) {
  const root = new T.Group();
  root.name = "Jesus Christ";
  root.userData.originalModel = true;
  const make = (hex, part) => {
    const m = pixelCreatureMaterial("jesus", hex, part);
    if (sky) {
      m.emissive.set(hex);
      m.emissiveIntensity = 0.6;
      m.transparent = true;
      m.fog = false;
      celestialMaterial(m);
    }
    return m;
  };
  const robe = make("#f3e9d2", "robe"),
    red = make("#ad3435", "sash"),
    skin = make("#b97e50", "skin"),
    hair = make("#4c3021", "hair"),
    eye = make("#30281e", "eye"),
    gold = make("#e8c86b", "halo");
  const box = (p, w, h, d, x, y, z, m) =>
    pixelCreatureBox(p, w, h, d, x, y, z, m);
  box(root, 0.84, 1.16, 0.48, 0, 0.77, 0, robe);
  box(root, 0.97, 0.18, 0.55, 0, 0.23, 0, robe);
  box(root, 0.17, 0.18, 0.32, -0.21, 0.08, 0.1, hair);
  box(root, 0.17, 0.18, 0.32, 0.21, 0.08, 0.1, hair);
  box(root, 0.54, 0.57, 0.5, 0, 1.67, 0, skin);
  box(root, 0.6, 0.18, 0.56, 0, 1.98, 0, hair);
  box(root, 0.11, 0.61, 0.53, -0.29, 1.68, 0, hair);
  box(root, 0.11, 0.61, 0.53, 0.29, 1.68, 0, hair);
  box(root, 0.55, 0.54, 0.11, 0, 1.71, -0.27, hair);
  box(root, 0.35, 0.16, 0.07, 0, 1.44, 0.28, hair);
  box(root, 0.08, 0.06, 0.035, -0.13, 1.74, 0.265, eye);
  box(root, 0.08, 0.06, 0.035, 0.13, 1.74, 0.265, eye);
  box(root, 0.08, 0.1, 0.065, 0, 1.63, 0.28, skin);
  box(root, 0.16, 0.035, 0.04, 0, 1.52, 0.304, robe);
  // A stepped crimson sash follows the cloth; no smooth or imported surfaces.
  for (let i = 0; i < 6; i++)
    box(root, 0.2, 0.19, 0.04, 0.31 - i * 0.105, 1.29 - i * 0.145, 0.265, red);
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new T.Group();
    arm.position.set(side * 0.43, 1.22, 0);
    arm.rotation.z = side * 0.36;
    box(arm, 0.31, 0.61, 0.36, side * 0.13, -0.23, 0, robe);
    box(arm, 0.22, 0.28, 0.24, side * 0.13, -0.65, 0.02, skin);
    root.add(arm);
    arms.push(arm);
  }
  for (const [x, y, w, h] of [
    [0, 2.15, 0.62, 0.065],
    [0, 1.43, 0.62, 0.065],
    [-0.4, 1.79, 0.065, 0.52],
    [0.4, 1.79, 0.065, 0.52],
    [-0.34, 2.08, 0.13, 0.08],
    [0.34, 2.08, 0.13, 0.08],
    [-0.34, 1.5, 0.13, 0.08],
    [0.34, 1.5, 0.13, 0.08],
  ])
    box(root, w, h, 0.06, x, y, -0.34, gold);
  root.userData.arms = arms;
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = !sky;
      o.receiveShadow = !sky;
    }
  });
  return root;
}
export class HeavenVisuals {
  constructor(scene) {
    this.sky = createJesus({ sky: true });
    this.visitor = createJesus();
    this.sky.visible = this.visitor.visible = false;
    scene.add(this.sky, this.visitor);
  }
  update(game, camera, time) {
    const active = game?.active && game.dimension === "heaven",
      vision = game?.heaven?.sky;
    this.visitor.visible = !!active;
    this.sky.visible = !!(
      !active &&
      game?.active &&
      game.dimension === "overworld" &&
      vision
    );
    if (active) {
      this.visitor.position.set(HEAVEN_JESUS.x, HEAVEN_JESUS.y, HEAVEN_JESUS.z);
      this.visitor.lookAt(camera.position.x, HEAVEN_JESUS.y, camera.position.z);
    }
    if (this.sky.visible) {
      const a = vision.age,
        fade = Math.min(1, a / 2.5, (SKY_DURATION - a) / 3);
      this.sky.position
        .copy(camera.position)
        .add(
          new T.Vector3(
            -Math.sin(vision.yaw) * 135,
            150,
            -Math.cos(vision.yaw) * 135,
          ),
        );
      this.sky.scale.setScalar(19);
      this.sky.lookAt(camera.position);
      this.sky.traverse((o) => {
        if (o.isMesh) o.material.opacity = fade * 0.83;
      });
    }
    for (const model of [this.sky, this.visitor])
      if (model.visible)
        model.userData.arms.forEach(
          (a, i) =>
            (a.rotation.z =
              (i ? 1 : -1) * (0.36 + Math.sin(time * 0.7) * 0.035)),
        );
  }
}
