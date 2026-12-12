import * as T from "three";
import {
  PSYCHIC_DISCIPLINES,
  PSYCHIC_EMOTIONS,
  PSYCHIC_MOBS,
  PSYCHIC_MOVE_ART,
} from "./psychic-data.js";
import {
  psychicEnabled,
  psychicTransformLength,
  psychicVisual,
} from "./psychic-state.js";
import { createPlayerModel } from "./player-model.js";
import { psychicCastPose, psychicPerformances } from "./psychic-performance.js";
import { PSYCHIC_BOSSES } from "./psychic-bosses.js";
export { psychicCastPose };

export function psychicSkin(original, state) {
  if (state?.discipline !== "mob") return original;
  if (state.active?.kind === "unknown") return "mob_unknown";
  if (state.active?.kind === "hundred") return "mob_awakened";
  return original;
}
export function posePsychicRig(model, state, elapsed) {
  if (!state) return;
  const cast = psychicCastPose(state);
  const { arms, legs, forearms, rig } = model.userData;
  if (cast) {
    for (const [i, arm] of arms.entries()) {
      const [reach, elbow, spread] = cast.arms[i];
      const side = i ? 1 : -1;
      arm.rotation.x = T.MathUtils.lerp(arm.rotation.x, reach, cast.weight);
      arm.rotation.y += side * cast.wrist * cast.weight;
      arm.rotation.z = T.MathUtils.lerp(
        arm.rotation.z,
        spread * side,
        cast.weight,
      );
      if (forearms?.[i])
        forearms[i].rotation.x = T.MathUtils.lerp(
          forearms[i].rotation.x,
          elbow,
          cast.weight,
        );
    }
    rig.rotation.x += cast.lean * cast.weight * 0.65;
    rig.rotation.z = cast.roll * cast.weight * 0.53;
    for (const [i, leg] of legs.entries())
      leg.rotation.x = T.MathUtils.lerp(
        leg.rotation.x,
        cast.step * (i ? 1 : -1),
        cast.weight * 0.7,
      );
  } else if (rig.userData.psiLean) {
    rig.rotation.z = 0;
  }
  rig.userData.psiLean = !!cast;
  if (state.flight) {
    const style = psychicPerformances[state.discipline];
    for (const [i, leg] of legs.entries())
      leg.rotation.x =
        -style.pitch * 0.62 +
        i * (style.step || 0.1) +
        0.065 * Math.sin(elapsed * 4 + i);
    rig.position.y += 0.055 * Math.sin(elapsed * (3 + style.step * 2));
  }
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
  if (entity.type === "divine_dimple") {
    const gold = new T.MeshLambertMaterial({
      color: "#d3a837",
      emissive: "#6e4c0a",
      emissiveIntensity: 0.36,
    });
    const bark = new T.MeshLambertMaterial({
      color: "#759243",
      emissive: "#143b18",
      emissiveIntensity: 0.38,
    });
    const rubies = new T.MeshBasicMaterial({ color: "#ef7650" });
    const roots = [];
    const arms = [];
    const chest = add(gold, [0.98, 1.1, 0.66], 0, 1.47, 0);
    add(bark, [0.66, 0.84, 0.54], 0, 0.59, 0);
    add(gold, [0.87, 0.69, 0.66], 0, 2.22, 0);
    for (const side of [-1, 1]) {
      add(eye, [0.2, 0.08, 0.032], side * 0.21, 2.32, -0.343);
      add(light, [0.094, 0.042, 0.035], side * 0.21, 2.32, -0.364);
      add(rubies, [0.18, 0.15, 0.033], side * 0.27, 2.15, -0.343);
      for (let i = 0; i < 3; i++) {
        const branch = add(
          i === 1 ? gold : bark,
          [0.2, 0.33 + i * 0.08, 0.21],
          side * (0.17 + i * 0.13),
          2.56 + i * 0.065,
          0.13,
        );
        branch.rotation.z = side * (-0.48 - i * 0.17);
      }
      const arm = new T.Group();
      arm.position.set(side * 0.56, 1.82, 0);
      root.add(arm);
      arms.push(arm);
      const shoulder = add(gold, [0.34, 0.72, 0.35], 0, -0.29, 0);
      arm.add(shoulder);
      const finger = add(bark, [0.22, 0.6, 0.25], 0, -0.8, 0);
      arm.add(finger);
    }
    for (let i = 0; i < 7; i++) {
      const vine = add(bark, [0.21, 0.24, 0.86], 0, 0, 0);
      roots.push(vine);
    }
    root.userData.tree = { chest, arms, roots };
    return root;
  }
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

export function animateSpirit(model, actor, time, animated) {
  const { arms, forearms, rig, tree } = model.userData;
  const windup =
    actor.psiWindup > 0
      ? Math.max(0, 1 - actor.psiWindup / (actor.psiDuration || 16))
      : 0;
  const strike = (actor.psiStrike || 0) / 15;
  const defeat = actor.psiFade > 0 ? 1 - actor.psiFade / 34 : 0;
  const t = animated ? time : 0;
  const progress = animated ? Math.max(windup, strike) : 0;
  const strain = Math.sin(windup * Math.PI * 0.5);
  if (tree) {
    const bloom = actor.psiPattern === "pollen";
    const harvest = actor.psiPattern === "harvest";
    for (const [i, arm] of tree.arms.entries()) {
      const side = i ? 1 : -1;
      arm.rotation.x =
        -0.24 -
        strain * (bloom ? 1.58 : 0.8 + i * 0.22) +
        strike * 0.28 +
        defeat * 1.25;
      arm.rotation.z =
        side * (0.26 + progress * 0.76 + Math.sin(t * 2.2 + i) * 0.12);
    }
    tree.chest.scale.y = 1.1 + 0.1 * progress;
    for (const [i, vine] of tree.roots.entries()) {
      const angle = (i * Math.PI * 2) / tree.roots.length;
      const reach = 0.52 + strike * (harvest ? 0.79 : bloom ? 0.12 : 0.45);
      vine.position.set(
        Math.cos(angle) * reach,
        0.14 + 0.09 * (1 + Math.sin(t * 3 + i)) + defeat * 1.0,
        Math.sin(angle) * reach,
      );
      vine.rotation.set(strain * 0.39 + defeat * 1.7, Math.PI * 0.5 - angle, 0);
    }
    model.scale.setScalar(1 - defeat * 0.18);
    model.scale.y *= 1 - defeat * 0.58;
    model.rotation.z += defeat * 0.33;
  } else if (arms?.length) {
    const mogami = actor.type === "mogami_spirit";
    const suzuki = actor.type === "toichiro_overload";
    for (const [i, arm] of arms.entries()) {
      const side = i ? 1 : -1;
      if (mogami) {
        const cross = actor.psiPattern === "cross";
        const inward = actor.psiPattern === "void";
        arm.rotation.set(
          -0.25 +
            Math.sin(t * 3 + i) * 0.12 -
            progress * (cross ? 1.44 : i ? 1.32 : 0.77),
          side * (0.18 + strain * (inward ? -0.47 : 0.5)),
          side * (0.2 + progress * (cross ? 0.95 : 0.55)),
        );
        forearms[i].rotation.x = -progress * (inward ? 1.46 : 0.43 + i * 0.52);
      } else if (suzuki) {
        const rush = actor.psiPattern === "drive";
        arm.rotation.set(
          -0.18 +
            Math.sin(t * 5 + i * Math.PI) * 0.16 -
            strike * (rush && i ? 1.66 : 0.94) -
            strain * (rush ? -0.59 : 1.56),
          side * 0.14,
          side * (0.18 + progress * 0.31),
        );
        forearms[i].rotation.x = -(rush
          ? 0.53 + strain * 0.44
          : 0.4 + strike * 0.68);
      } else {
        arm.rotation.x = -0.1 - progress * (i ? 1.3 : 1.05);
        arm.rotation.z =
          side * (0.12 + (actor.psiGuard ? 0.55 : progress * 0.39));
        forearms[i].rotation.x = -progress * 0.56;
      }
    }
    if (mogami || suzuki) {
      rig.rotation.x = mogami
        ? -0.11 * Math.sin(t * 3 + progress) + defeat * 0.43
        : -0.12 + strain * 0.42 + strike * 0.34 + defeat * 1.23;
      rig.rotation.z = mogami
        ? progress * 0.17 + defeat * 0.51
        : strike * -0.18 + defeat * -0.27;
      rig.scale.setScalar(1.17 * (1 - defeat * (mogami ? 0.68 : 0.21)));
    }
  } else {
    const coil = progress + Math.sin(t * 3.8) * 0.045;
    model.scale.set(1 + coil * 0.13, 1 - coil * 0.13, 1 + coil * 0.13);
    model.rotation.x = coil * -0.12;
  }
}

const motifs = {
  mob: { light: "#fce3ff", ink: "#a953f4", turns: 3, style: "orbit" },
  teru: { light: "#fff6cb", ink: "#ffd067", turns: 2, style: "slashes" },
  ritsu: { light: "#d6eeff", ink: "#7697ff", turns: 4, style: "grids" },
  sho: { light: "#fff0bd", ink: "#ff704c", turns: 5, style: "jets" },
  toichiro: { light: "#ffd9aa", ink: "#ff535d", turns: 3, style: "coils" },
  serizawa: { light: "#a9fff6", ink: "#46d8c7", turns: 5, style: "canopy" },
  dimple: { light: "#fff8a7", ink: "#88f350", turns: 5, style: "wisps" },
  reigen: { light: "#fff6dc", ink: "#ffaac4", turns: 5, style: "paper" },
};

const bossPaint = {
  mogami_spirit: ["#9973ef", "#f0bfff", 4],
  toichiro_overload: ["#ff673e", "#ffe3a2", 6],
  divine_dimple: ["#9bde4c", "#ffe270", 7],
};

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
    this.bars = new T.InstancedMesh(
      new T.BoxGeometry(1, 1, 1),
      glowMaterial(0.67),
      140,
    );
    this.warnings = new T.InstancedMesh(
      new T.RingGeometry(0.91, 1, 48).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        color: "#fff",
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
        side: T.DoubleSide,
      }),
      30,
    );
    this.bossCues = new Map();
    this.bursts = [];
    for (const batch of [
      this.rings,
      this.debris,
      this.scan,
      this.ribbons,
      this.sparks,
      this.bars,
      this.warnings,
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
      warnings = 0,
      bars = 0,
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
      const streak = (x, y, z, sx, sy, sz, color, rx, ry, rz) => {
        if (bars < 140)
          this.paint(this.bars, bars++, x, y, z, sx, sy, sz, color, rx, ry, rz);
      };
      const motif = (actor, info) => {
        const style = motifs[info.discipline];
        const action = info.chargingMove || (info.gesture ? info.move : null);
        if (!action && !info.flight && !info.active && !info.guard) return;
        const timeInCast = 1 - info.gesture / 16;
        const charge = info.charge / 28;
        const p = info.chargingMove ? charge * 0.4 : timeInCast;
        const span = 0.45 + p * (action ? 1.15 : 0.32);
        const x = actor.x,
          y = actor.y + 0.9,
          z = actor.z;
        const yaw = actor.yaw || 0;
        for (let i = 0; i < Math.max(2, style.turns + level - 2); i++) {
          const azimuth = i * 2.399 + p * 2.2;
          const color = i % 2 ? style.ink : style.light;
          switch (style.style) {
            case "orbit":
              stroke(
                x,
                y - 0.44 + i * 0.31,
                z,
                span * 1.5,
                span * 0.91,
                color,
                1.18 - i * 0.39,
                yaw + p,
                azimuth,
              );
              break;
            case "slashes":
              streak(
                x - Math.sin(yaw) * span,
                y + (i - 1) * 0.22,
                z - Math.cos(yaw) * span,
                span * 1.6,
                0.024,
                0.055,
                color,
                -0.35,
                yaw,
                azimuth * 0.34 - 0.45,
              );
              break;
            case "grids":
              streak(
                x + Math.cos(azimuth) * span,
                y + Math.sin(azimuth) * 0.6,
                z + Math.sin(azimuth) * span,
                0.038,
                0.78 * span,
                0.042,
                color,
                0,
                azimuth,
                0.21 * p,
              );
              streak(
                x + Math.cos(azimuth) * span,
                y + 0.21,
                z + Math.sin(azimuth) * span,
                0.78 * span,
                0.037,
                0.037,
                color,
                0,
                -azimuth,
                0.17,
              );
              break;
            case "jets":
              streak(
                x + Math.cos(yaw) * (i - 1) * 0.33 + Math.sin(yaw) * span,
                y - 0.48 + (i % 2) * 0.48,
                z - Math.sin(yaw) * (i - 1) * 0.33 + Math.cos(yaw) * span,
                0.075,
                0.043,
                span * (1.2 + i * 0.13),
                color,
                -0.13 + (i % 3) * 0.19,
                yaw,
                0,
              );
              break;
            case "coils":
              stroke(
                x,
                y - 0.65 + i * 0.42,
                z,
                span * 1.37,
                span * 1.37,
                color,
                1.34,
                yaw,
                azimuth,
              );
              break;
            case "canopy":
              stroke(
                x,
                y + 0.24 + i * 0.18,
                z,
                span * (1.66 - i * 0.12),
                span * (1.15 - i * 0.08),
                color,
                1.32 - 0.08 * i,
                yaw,
                azimuth,
              );
              break;
            case "wisps":
              shard(
                x + Math.cos(azimuth) * span,
                y + Math.sin(time * 3.8 + i) * 0.36,
                z + Math.sin(azimuth) * span,
                0.14,
                0.25 + p * 0.21,
                color,
                azimuth,
              );
              break;
            case "paper":
              if (!action) break;
              streak(
                x - Math.sin(yaw) * span + Math.cos(azimuth) * span,
                y + Math.sin(azimuth) * 0.58,
                z - Math.cos(yaw) * span + Math.sin(azimuth) * span,
                0.075 + p * 0.13,
                0.026,
                0.12,
                color,
                azimuth,
                yaw - azimuth,
                0.4 * i,
              );
              break;
          }
        }
      };
      const seenBosses = new Set();
      const bossField = (e) => {
        const colors = bossPaint[e.type];
        const profile = PSYCHIC_BOSSES[e.type];
        if (!profile || !e.psiFieldHome || (e.hp <= 0 && !e.psiFade))
          return false;
        seenBosses.add(e.id);
        const [ink, light, count] = colors;
        const home = e.psiFieldHome;
        const winding = e.psiWindup > 0;
        const impact = (e.psiStrike || 0) / 15;
        const dying = e.psiFade ? 1 - e.psiFade / 34 : 0;
        const signal = e.psiFade
          ? "defeat"
          : winding
            ? e.psiPattern
            : impact > 0
              ? "strike"
              : "";
        if (signal && this.bossCues.get(e.id) !== signal)
          game.psychicSound?.(
            `${e.type}:${signal === "strike" ? "strike" : signal === "defeat" ? "defeat" : "wind"}`,
            e,
          );
        this.bossCues.set(e.id, signal);
        const opacity = dying ? 1 - dying : 0.9;
        if (warnings < 30)
          this.instance(
            this.warnings,
            warnings++,
            home.x,
            home.y + 0.06,
            home.z,
            8.4 + dying * 1.5,
            ink,
          );
        for (let i = 0; i < count + level; i++) {
          const theta = (i * Math.PI * 2) / (count + level);
          const range = 7.65 + dying * 2.5;
          const x = home.x + Math.sin(theta) * range;
          const z = home.z + Math.cos(theta) * range;
          const y = home.y + 0.54 + Math.sin(time * 2 + i) * 0.13;
          if (e.type === "mogami_spirit")
            streak(
              x,
              y + 0.59 + dying,
              z,
              0.12,
              1.38 * opacity,
              0.09,
              i % 2 ? light : ink,
              0.28,
              theta,
              -0.32,
            );
          else if (e.type === "toichiro_overload")
            streak(
              x,
              y - 0.22,
              z,
              0.73 * opacity,
              0.064,
              0.18,
              i % 2 ? light : ink,
              0.03,
              theta,
              0,
            );
          else
            streak(
              x,
              y - 0.19,
              z,
              0.13,
              0.91 * opacity,
              0.13,
              i % 2 ? light : ink,
              0.61,
              theta,
              0.25,
            );
        }
        if (dying)
          for (let i = 0; i < 12 + level * 4; i++) {
            const theta = i * 2.399;
            const r = (1 + (i % 5) * 0.2) * (dying + 0.1) * 2.2;
            shard(
              e.x + Math.sin(theta) * r,
              e.y + 0.55 + dying * (1 + (i % 4)),
              e.z + Math.cos(theta) * r,
              (0.1 + (i % 3) * 0.024) * opacity,
              (0.3 + r * 0.19) * opacity,
              i % 2 ? ink : light,
              theta,
            );
          }
        if (e.type === "mogami_spirit" && winding && e.psiPattern !== "haunt") {
          for (let i = 0; i < 3 + level; i++) {
            const angle = i * 2.399 + time * 0.7;
            const x = e.x + Math.cos(angle) * 1.9;
            const z = e.z + Math.sin(angle) * 1.9;
            streak(
              x,
              e.y + 0.88 + Math.sin(angle * 3) * 0.22,
              z,
              0.36,
              1.38,
              0.12,
              i % 2 ? "#7249bb" : "#50357c",
              0.23,
              -angle,
              0.34 * Math.sin(angle),
            );
            shard(
              x,
              e.y + 1.73 + Math.sin(angle * 3) * 0.22,
              z,
              0.19,
              0.23,
              ink,
              angle,
            );
          }
        }
        const zones =
          (winding || impact > 0) && Array.isArray(e.psiZones)
            ? e.psiZones
            : [];
        for (const zone of zones) {
          const color = winding ? ink : light;
          if (Number.isFinite(zone.radius) && warnings < 30) {
            this.instance(
              this.warnings,
              warnings++,
              zone.x,
              zone.y + 0.1,
              zone.z,
              zone.radius,
              color,
            );
            if (warnings < 30 && winding)
              this.instance(
                this.warnings,
                warnings++,
                zone.x,
                zone.y + 0.12,
                zone.z,
                zone.radius *
                  (1 - 0.63 * Math.max(0, e.psiWindup / (e.psiDuration || 30))),
                light,
              );
            if (impact > 0)
              for (let i = 0; i < 6 + level * 4; i++) {
                const theta = i * 2.399;
                const r = zone.radius * (0.24 + (i % 3) * 0.24);
                shard(
                  zone.x + Math.cos(theta) * r,
                  zone.y + (1 - impact) * 2.5,
                  zone.z + Math.sin(theta) * r,
                  impact * 0.14,
                  impact * 0.48,
                  color,
                  theta,
                );
              }
          } else if (Number.isFinite(zone.length)) {
            const mid = zone.length * 0.5;
            const sin = Math.sin(zone.yaw),
              cos = Math.cos(zone.yaw);
            for (const side of [-1, 1]) {
              const edge = side * zone.width * 0.5;
              streak(
                zone.x + sin * mid + cos * edge,
                zone.y + 0.115,
                zone.z + cos * mid - sin * edge,
                0.079,
                0.038,
                zone.length,
                color,
                0,
                zone.yaw,
                0,
              );
            }
            if (impact > 0)
              for (let n = 1; n <= 6 + level; n++) {
                const t = (n * zone.length) / (7 + level);
                const root = e.type === "divine_dimple";
                streak(
                  zone.x + sin * t,
                  zone.y + impact * 0.4,
                  zone.z + cos * t,
                  root ? 0.22 : zone.width * 0.83,
                  root ? impact * 1.6 : 0.06,
                  root ? 0.26 : 0.55,
                  color,
                  root ? impact * 0.56 + 0.2 : 0,
                  zone.yaw,
                  root ? Math.sin(n) * 0.33 : 0,
                );
              }
          }
        }
        if (e.psiPattern === "barrage" && winding && e.psiAim) {
          const aim = e.psiAim;
          const yaw = Math.atan2(aim.x - e.x, aim.z - e.z);
          for (const spread of [-0.24, 0, 0.24])
            streak(
              e.x + Math.sin(yaw + spread) * 2,
              e.y + 0.8,
              e.z + Math.cos(yaw + spread) * 2,
              0.055,
              0.05,
              4,
              ink,
              0,
              yaw + spread,
              0,
            );
        }
        return winding || impact > 0 || dying > 0;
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
        motif(actor, info);
        if (info.active) {
          const { kind, ticks } = info.active;
          const onset = (psychicTransformLength[kind] - ticks) / 27;
          if (onset >= 0 && onset < 1)
            for (let i = 0; i < 3 + level; i++) {
              const span = 0.75 + onset * (kind === "unknown" ? 5.8 : 3.6);
              const lean =
                kind === "borrowed"
                  ? 0.92
                  : kind === "overload"
                    ? 1.48
                    : 0.52 + i * 0.31;
              stroke(
                actor.x,
                actor.y + 0.4 + i * 0.23,
                actor.z,
                span,
                span * 0.8,
                color,
                lean,
                onset * 2 + i * 0.23,
                i * 2.399 + onset * 3.7,
              );
            }
        }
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
          (e.hp <= 0 && !e.psiFade)
        )
          continue;
        const spec = PSYCHIC_MOBS[e.type];
        if (e.psiEmpowered > 0 && e.possessed > 0) {
          stroke(
            e.x,
            e.y + 0.7,
            e.z,
            0.69,
            0.72,
            "#bfff91",
            1.39,
            time * 2,
            time * 2.7,
          );
          stroke(
            e.x,
            e.y + 1.1,
            e.z,
            0.57,
            0.58,
            "#ddfb82",
            1.03,
            -time * 1.9,
            time * 2,
          );
        }
        if (spec?.boss) bossField(e);
        if (
          !spec?.boss &&
          rings < 24 &&
          (e.psiWindup || e.psiGuard || e.possessed)
        ) {
          const radius = e.psiPattern === "siphon" ? 3.6 : 0.9;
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
        if (eyes > 0 && spec && e.hp > 0 && marks < 12) {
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
      for (const key of this.bossCues.keys())
        if (!seenBosses.has(key)) this.bossCues.delete(key);
    } else {
      this.bursts.length = 0;
      this.bossCues.clear();
    }
    for (const [mesh, count] of [
      [this.rings, rings],
      [this.debris, debris],
      [this.scan, marks],
      [this.ribbons, ribbons],
      [this.sparks, sparks],
      [this.bars, bars],
      [this.warnings, warnings],
    ]) {
      mesh.count = count;
      if (count) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
  }
}
