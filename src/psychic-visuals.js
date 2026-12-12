import * as T from "three";
import {
  PSYCHIC_DISCIPLINES,
  PSYCHIC_EMOTIONS,
  PSYCHIC_MOBS,
  PSYCHIC_MOVE_ART,
} from "./psychic-data.js";
import { psychicEnabled, psychicVisual } from "./psychic-state.js";
import { createPlayerModel } from "./player-model.js";

export function psychicSkin(original, state) {
  if (state?.discipline !== "mob") return original;
  if (state.active?.kind === "unknown") return "mob_unknown";
  if (state.active?.kind === "hundred") return "mob_awakened";
  return original;
}
const castingPoses = {
  bolt: [
    [-0.4, -0.6, -0.45],
    [-1.5, -0.14, -0.18],
  ],
  force: [
    [-0.8, -0.5, -0.5],
    [-1.25, -0.65, -0.3],
  ],
  ward: [
    [-0.95, -1.1, -0.24],
    [-1.05, -1.0, -0.24],
  ],
  motion: [
    [-0.3, -0.7, -0.2],
    [0.65, -0.2, -0.3],
  ],
  slash: [
    [-0.2, -0.5, -0.4],
    [-1.1, -0.4, -0.86],
  ],
  bind: [
    [-1.24, -0.4, -0.48],
    [-1.24, -0.4, -0.48],
  ],
  wave: [
    [-1.1, -0.3, -0.62],
    [-1.1, -0.3, -0.62],
  ],
  beam: [
    [-1.42, -0.23, -0.31],
    [-1.42, -0.23, -0.31],
  ],
  sense: [
    [-0.25, -0.38, -0.2],
    [-1.68, -1.12, -0.28],
  ],
  scatter: [
    [-0.35, -0.4, -0.3],
    [-1.25, -0.32, -0.7],
  ],
};
export function psychicCastPose(state) {
  if (!state) return null;
  const weight = Math.max(
    (state.gesture || 0) / 16,
    (state.charge || 0) / 28,
    state.guard ? 0.55 : 0,
  );
  if (!weight) return null;
  const type = PSYCHIC_MOVE_ART[state.chargingMove || state.move]?.[2];
  return {
    arms: castingPoses[type || (state.guard ? "ward" : "force")],
    weight,
    twoHanded: ["ward", "beam", "bind", "wave"].includes(type) || !!state.guard,
  };
}
export function posePsychicRig(model, state, elapsed) {
  if (!state) return;
  const cast = psychicCastPose(state);
  const { arms, legs, forearms } = model.userData;
  if (cast)
    for (const [i, arm] of arms.entries()) {
      const [reach, elbow, spread] = cast.arms[i];
      arm.rotation.x = T.MathUtils.lerp(arm.rotation.x, reach, cast.weight);
      arm.rotation.z = T.MathUtils.lerp(
        arm.rotation.z,
        spread * (i ? 1 : -1),
        cast.weight,
      );
      if (forearms?.[i])
        forearms[i].rotation.x = T.MathUtils.lerp(
          forearms[i].rotation.x,
          elbow,
          cast.weight,
        );
    }
  if (state.flight)
    legs.forEach((leg, i) => {
      leg.rotation.x = -0.14 + i * 0.31 + 0.045 * Math.sin(elapsed * 4 + i);
    });
}

const boltColors = {
  blast: "#dba3ff",
  output: "#ff7969",
  businessCard: "#4ef3d3",
};
export function createPsychicBolt(move) {
  const color = boltColors[move] || boltColors.blast;
  const bolt = new T.Group();
  const card = move === "businessCard";
  const radius = move === "output" ? 0.23 : 0.14;
  bolt.add(
    new T.Mesh(
      card
        ? new T.BoxGeometry(0.31, 0.035, 0.17)
        : new T.IcosahedronGeometry(radius, 1),
      new T.MeshBasicMaterial({ color: "#fff6f9" }),
    ),
  );
  const corona = new T.Mesh(
    card
      ? new T.BoxGeometry(0.43, 0.055, 0.25)
      : new T.IcosahedronGeometry(radius * 1.55, 0),
    glowMaterial(0.72, color),
  );
  bolt.add(corona);
  const wake = new T.Mesh(
    new T.ConeGeometry(radius * 0.68, 0.85, 5),
    glowMaterial(0.48, color),
  );
  wake.rotation.x = Math.PI * 0.5;
  wake.position.z = 0.46;
  bolt.add(wake);
  return bolt;
}

function glowMaterial(opacity, color = "#fff") {
  return new T.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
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
    this.ribbons = new T.InstancedMesh(
      new T.RingGeometry(0.82, 1, 24, 1, 0, Math.PI * 1.36),
      glowMaterial(0.59),
      48,
    );
    this.sparks = new T.InstancedMesh(
      new T.OctahedronGeometry(1, 0),
      glowMaterial(0.79),
      100,
    );
    this.bursts = [];
    for (const batch of [
      this.rings,
      this.debris,
      this.scan,
      this.ribbons,
      this.sparks,
    ]) {
      batch.frustumCulled = false;
      batch.count = 0;
      scene.add(batch);
    }
  }
  impact(point, move) {
    if (this.bursts.length >= 16) this.bursts.shift();
    this.bursts.push({
      ...point,
      color: boltColors[move] || boltColors.blast,
      time: null,
    });
  }
  paint(mesh, index, x, y, z, sx, sy, sz, color, rx, ry, rz) {
    const t = this.pose;
    t.position.set(x, y, z);
    t.scale.set(sx, sy, sz);
    t.rotation.set(rx, ry, rz);
    t.updateMatrix();
    mesh.setMatrixAt(index, t.matrix);
    mesh.setColorAt(index, this.color.set(color));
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
      marks = 0,
      ribbons = 0,
      sparks = 0;
    if (game?.active && psychicEnabled(game)) {
      const state = psychicVisual(game.player.psychic);
      const eyes = game.player.psychic?.detect;
      const level = Math.max(
        0,
        ["low", "medium", "high", "ultra"].indexOf(game.settings.psychicVfx),
      );
      const stroke = (x, y, z, sx, sy, color, rx, ry, rz) => {
        if (ribbons < 48)
          this.paint(
            this.ribbons,
            ribbons++,
            x,
            y,
            z,
            sx,
            sy,
            1,
            color,
            rx,
            ry,
            rz,
          );
      };
      const shard = (x, y, z, size, length, color, angle) => {
        if (sparks < 100)
          this.paint(
            this.sparks,
            sparks++,
            x,
            y,
            z,
            size,
            length,
            size,
            color,
            0.64,
            angle,
            angle * 0.61,
          );
      };
      const showCast = (actor, info, color) => {
        const key = info.chargingMove || info.move;
        const kind = PSYCHIC_MOVE_ART[key]?.[2];
        if (!kind && !info.bend) return;
        const yaw = actor.yaw || 0,
          pitch = actor.pitch || 0;
        const progress = 1 - info.gesture / 16;
        const charging = info.charge > 0;
        const reach = charging ? 0.85 : 0.65 + progress * 4.2;
        const dx = -Math.sin(yaw) * Math.cos(pitch);
        const dz = -Math.cos(yaw) * Math.cos(pitch);
        const dy = Math.sin(pitch);
        const x = actor.x,
          y = actor.y + 1.06,
          z = actor.z;
        const forward = (offset, height, width, scaleY, rx, ry, rz) =>
          stroke(
            x + dx * offset,
            y + dy * offset + height,
            z + dz * offset,
            width,
            scaleY,
            color,
            rx,
            ry,
            rz,
          );
        if (info.bend && level > 0) {
          for (let i = 0; i < 3; i++)
            forward(
              0,
              i * 0.29 - 0.42,
              0.6,
              0.46,
              1.52 + i * 0.18,
              yaw,
              time * 2 + i * 2.1,
            );
        }
        if (!kind || (!charging && !info.gesture)) return;
        switch (kind) {
          case "beam":
            for (let i = 0; i < (level > 0 ? 4 : 2); i++)
              forward(
                reach * (i + 1) * 0.62,
                0.22,
                0.4 + progress * 0.4,
                0.5,
                -pitch,
                yaw,
                time * 7 + i,
              );
            break;
          case "slash":
            forward(
              0.95 + progress * 2.6,
              0,
              0.7 + progress,
              0.72 + progress,
              0.3,
              yaw,
              -0.95 + progress * 2.7,
            );
            if (level > 0)
              forward(
                1.25 + progress * 2.4,
                -0.14,
                0.96 + progress,
                0.86,
                0.52,
                yaw,
                -1.2 + progress * 2.6,
              );
            break;
          case "bind":
            forward(
              0.8 + progress,
              0.12,
              0.72 - progress * 0.24,
              0.72,
              0.3,
              yaw,
              progress * 3.5,
            );
            forward(
              0.9 + progress,
              0.12,
              0.82,
              0.48,
              -0.6,
              yaw,
              -progress * 4.2,
            );
            break;
          case "ward":
            forward(
              0.46,
              key === "umbrella" ? 0.39 : 0.08,
              0.75 + progress * 0.55,
              0.78,
              key === "umbrella" ? 1.3 : 0,
              yaw,
              progress * 3.14,
            );
            break;
          case "motion":
            forward(
              -0.55 - progress,
              -0.36,
              0.7 + progress * 0.6,
              0.45 + progress,
              0.13,
              yaw,
              0.8,
            );
            break;
          case "wave":
          case "sense":
            for (let i = 0; i < (level > 0 ? 3 : 1); i++)
              forward(
                0,
                -0.91 + i * 0.14,
                0.6 + progress * (2.9 + i * 0.7),
                0.62 + progress * 3.65,
                -Math.PI / 2,
                0,
                i * 2.1,
              );
            break;
          case "scatter":
            break;
          default:
            forward(
              charging ? 0.65 : reach * 0.52,
              0.24,
              0.35 + progress * 0.36,
              0.32 + progress * 0.5,
              -pitch,
              yaw,
              progress * 4.6,
            );
        }
        const count = kind === "scatter" ? 12 + level * 4 : 3 + level * 4;
        for (let i = 0; i < count; i++) {
          const angle = i * 2.399 + (charging ? time * 2 : progress);
          const offset =
            kind === "scatter" ? reach * (0.48 + (i % 4) * 0.22) : reach * 0.34;
          const field = 0.16 + progress * (kind === "scatter" ? 1.36 : 0.68);
          const size =
            (0.055 + (i % 3) * 0.012) * (charging ? 1 : 1 - progress * 0.78);
          shard(
            x + dx * offset + Math.cos(angle) * field,
            y + dy * offset + Math.sin(angle) * field,
            z + dz * offset + Math.sin(angle * 1.8) * field,
            size,
            size * 2.5,
            kind === "scatter" ? "#fff4dd" : color,
            angle,
          );
        }
      };
      this.bursts = this.bursts.filter((burst) => {
        burst.time ??= time;
        const age = (time - burst.time) / 0.38;
        if (age >= 1) return false;
        stroke(
          burst.x,
          burst.y,
          burst.z,
          0.18 + age * 1.46,
          0.18 + age * 1.46,
          burst.color,
          1.1,
          0,
          age * 2,
        );
        for (let i = 0; i < 5 + Math.max(0, level) * 4; i++) {
          const angle = i * 2.399;
          const spread = 0.18 + i * 0.018 + age * 1.04;
          const size = (1 - age) * 0.085;
          shard(
            burst.x + Math.cos(angle) * spread,
            burst.y + Math.sin(angle * 3) * spread,
            burst.z + Math.sin(angle) * spread,
            size,
            size * 2.3,
            burst.color,
            angle,
          );
        }
        return true;
      });
      const aura = (actor, info) => {
        if (
          !info ||
          !(
            info.guard ||
            info.flight ||
            info.reinforce ||
            info.active ||
            info.charge ||
            info.bend ||
            info.gesture
          ) ||
          rings >= 20
        )
          return;
        const color = info.active
          ? PSYCHIC_EMOTIONS[info.active.mood][1]
          : PSYCHIC_DISCIPLINES[info.discipline].color;
        showCast(actor, info, color);
        this.instance(
          this.rings,
          rings++,
          actor.x,
          actor.y + 0.09,
          actor.z,
          info.guard ? 1.45 : 0.67 + 0.12 * Math.sin(time * 6),
          color,
        );
        if (info.guard && level > 0) {
          const yaw = actor.yaw || 0;
          for (let i = 0; i < 2 + level; i++)
            stroke(
              actor.x - Math.sin(yaw) * 0.52,
              actor.y + 1 + i * 0.09,
              actor.z - Math.cos(yaw) * 0.52,
              0.72 + i * 0.09,
              0.85 + i * 0.065,
              color,
              i * 0.24,
              yaw,
              time * 0.9 + i * 1.6,
            );
        }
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
      aura(game.player, state);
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
    } else this.bursts.length = 0;
    for (const [mesh, count] of [
      [this.rings, rings],
      [this.debris, debris],
      [this.scan, marks],
      [this.ribbons, ribbons],
      [this.sparks, sparks],
    ]) {
      mesh.count = count;
      if (count) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
  }
}
