import * as T from "three";
import {
  PSYCHIC_DISCIPLINES,
  PSYCHIC_EMOTIONS,
  PSYCHIC_MOBS,
} from "./psychic-data.js";
import { psychicEnabled, psychicVisual } from "./psychic-state.js";
import { createPlayerModel } from "./player-model.js";

export function psychicSkin(original, state) {
  if (state?.discipline !== "mob") return original;
  if (state.active?.kind === "unknown") return "mob_unknown";
  if (state.active?.kind === "hundred") return "mob_awakened";
  return original;
}
export function posePsychicRig(model, state, elapsed) {
  if (!state?.gesture && !state?.charge && !state?.flight && !state?.guard)
    return;
  const pulse = Math.max((state.gesture || 0) / 16, (state.charge || 0) / 28);
  const { arms, legs, forearms } = model.userData;
  const both =
    !!state.guard ||
    state.discipline === "serizawa" ||
    state.active?.kind === "unknown";
  for (let i = 0; i < arms.length; i++) {
    const amount = both ? 0.8 : i ? pulse : pulse * 0.28;
    arms[i].rotation.x = T.MathUtils.lerp(
      arms[i].rotation.x,
      -1.1 - Math.sin(elapsed * 11) * 0.08,
      amount,
    );
    arms[i].rotation.z += (i ? -0.22 : 0.22) * amount;
    if (forearms?.[i])
      forearms[i].rotation.x = T.MathUtils.lerp(
        forearms[i].rotation.x,
        -0.55,
        amount,
      );
  }
  if (state.flight)
    legs.forEach((leg, i) => {
      leg.rotation.x = -0.17 + i * 0.35;
    });
}

export function createSpiritModel(entity) {
  const spec = PSYCHIC_MOBS[entity.type];
  if (spec.skin) {
    const model = createPlayerModel(spec.skin);
    if (spec.boss) model.userData.rig.scale.setScalar(1.17);
    return model;
  }
  const root = new T.Group();
  const material = new T.MeshLambertMaterial({
    color: spec.color,
    emissive: spec.color,
    emissiveIntensity: 0.18,
  });
  const eye = new T.MeshBasicMaterial({ color: "#1b1330" });
  const light = new T.MeshBasicMaterial({ color: "#f9e6d4" });
  const geometry = new T.BoxGeometry(1, 1, 1);
  const add = (mat, size, x, y, z) => {
    const block = new T.Mesh(geometry, mat);
    block.position.set(x, y, z);
    block.scale.set(...size);
    root.add(block);
    return block;
  };
  const w = spec.width,
    h = spec.height;
  add(material, [w, h * 0.63, w * 0.86], 0, h * 0.53, 0);
  add(material, [w * 0.64, h * 0.22, w * 0.64], 0, h * 0.22, 0);
  add(material, [w * 0.7, h * 0.13, w * 0.62], 0, h * 0.89, 0);
  for (const side of [-1, 1]) {
    add(
      eye,
      [w * 0.21, h * 0.125, 0.034],
      side * w * 0.232,
      h * 0.62,
      -w * 0.446,
    );
    add(
      light,
      [w * 0.072, h * 0.067, 0.033],
      side * w * 0.232,
      h * 0.628,
      -w * 0.468,
    );
    if (spec.behavior === "tree")
      add(
        material,
        [w * 0.42, h * 0.31, w * 0.46],
        side * w * 0.41,
        h * 0.92,
        0,
      );
  }
  return root;
}

export class PsychicVisuals {
  constructor(scene) {
    this.scene = scene;
    this.pose = new T.Object3D();
    this.color = new T.Color();
    this.rings = new T.InstancedMesh(
      new T.RingGeometry(0.84, 1, 40).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        color: "#fff",
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        side: T.DoubleSide,
      }),
      24,
    );
    this.debris = new T.InstancedMesh(
      new T.BoxGeometry(0.12, 0.15, 0.12),
      new T.MeshLambertMaterial({ color: "#fff", emissive: "#3f3250" }),
      16,
    );
    this.scan = new T.InstancedMesh(
      new T.RingGeometry(0.24, 0.31, 8),
      new T.MeshBasicMaterial({
        color: "#aee6ff",
        depthTest: false,
        depthWrite: false,
        transparent: true,
        opacity: 0.8,
        side: T.DoubleSide,
      }),
      12,
    );
    for (const batch of [this.rings, this.debris, this.scan]) {
      batch.frustumCulled = false;
      batch.count = 0;
      scene.add(batch);
    }
  }
  instance(mesh, index, x, y, z, scale, light, angle = 0) {
    const t = this.pose;
    t.position.set(x, y, z);
    t.rotation.set(0, angle, 0);
    t.scale.setScalar(scale);
    t.updateMatrix();
    mesh.setMatrixAt(index, t.matrix);
    if (light) mesh.setColorAt(index, this.color.set(light));
  }
  update(game, position, time) {
    let rings = 0,
      debris = 0,
      marks = 0;
    if (game?.active && psychicEnabled(game)) {
      const state = psychicVisual(game.player.psychic);
      const eyes = game.player.psychic?.detect;
      const level = ["low", "medium", "high", "ultra"].indexOf(
        game.settings.psychicVfx,
      );
      const aura = (actor, info) => {
        if (
          !info ||
          !(
            info.guard ||
            info.flight ||
            info.reinforce ||
            info.active ||
            info.gesture
          ) ||
          rings >= 20
        )
          return;
        const color = info.active
          ? PSYCHIC_EMOTIONS[info.active.mood][1]
          : PSYCHIC_DISCIPLINES[info.discipline].color;
        this.instance(
          this.rings,
          rings++,
          actor.x,
          actor.y + 0.09,
          actor.z,
          info.guard ? 1.45 : 0.67 + 0.12 * Math.sin(time * 6),
          color,
        );
        if (info.active || (info.guard && level > 0)) {
          this.instance(
            this.rings,
            rings++,
            actor.x,
            actor.y + 0.77 + 0.14 * Math.sin(time * 3.5),
            actor.z,
            info.guard ? 1.15 : 0.92,
            color,
          );
        }
        if (info.active && level > 0 && debris === 0)
          for (let i = 0; i < Math.min(16, 4 + level * 4); i++) {
            const angle = i * 2.399 + time * 1.8;
            this.instance(
              this.debris,
              debris++,
              actor.x + Math.sin(angle) * (1.55 + i * 0.03),
              actor.y + 0.2 + ((i * 0.31 + time * 0.55) % 1.7),
              actor.z + Math.cos(angle) * (1.55 + i * 0.03),
              0.75 + (i % 3) * 0.19,
              color,
              angle,
            );
          }
      };
      aura(position, state);
      for (const remote of game.multiplayer?.remotePoses || [])
        if (
          remote.id !== game.multiplayer.id &&
          !remote.multiplayerAway &&
          Math.hypot(position.x - remote.x, position.z - remote.z) < 32
        )
          aura(remote, psychicVisual(remote.psychic));
      for (const e of game.entities) {
        if (
          Math.abs(e.x - position.x) > 34 ||
          Math.abs(e.z - position.z) > 34 ||
          e.hp <= 0
        )
          continue;
        const spec = PSYCHIC_MOBS[e.type];
        if (rings < 24 && (e.psiWindup || e.psiGuard || e.possessed)) {
          const radius =
            { overload: 7, roots: 5.5, siphon: 3.6 }[e.psiPattern] || 0.9;
          this.instance(
            this.rings,
            rings++,
            e.x,
            e.y + 0.065,
            e.z,
            e.psiWindup ? radius : 0.83,
            e.possessed
              ? "#9ee96f"
              : e.psiGuard
                ? "#77e6bf"
                : spec?.color || "#c397ff",
          );
        }
        if (eyes > 0 && spec && marks < 12) {
          this.instance(
            this.scan,
            marks++,
            e.x,
            e.y + spec.height + 0.46,
            e.z,
            0.75,
            spec.color,
          );
          this.pose.rotation.y = game.player.yaw;
          this.pose.updateMatrix();
          this.scan.setMatrixAt(marks - 1, this.pose.matrix);
        }
      }
    }
    for (const [mesh, count] of [
      [this.rings, rings],
      [this.debris, debris],
      [this.scan, marks],
    ]) {
      mesh.count = count;
      if (count) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
  }
}
