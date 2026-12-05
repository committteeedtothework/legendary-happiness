import { B, BLOCKS, MOB_INFO, HOSTILE_TYPES, makeStack, SEA } from "./data.js";
import { hash } from "./random.js";
import { collides } from "./physics.js";
import { activeEra } from "./era-world.js";
import { combatClear } from "./defenders.js";
import { playWorldSound } from "./spatial-audio.js";
export function eraCreaturePool(era, biome, hostile = false) {
  if (era === "past")
    return hostile
      ? biome === "fern_jungle"
        ? ["velociraptor", "velociraptor", "tyrannosaurus"]
        : ["velociraptor", "tyrannosaurus"]
      : biome === "amber_highlands"
        ? ["mammoth", "saber_cat", "stegosaurus"]
        : biome === "prehistoric_coast"
          ? ["pteranodon", "triceratops", "stegosaurus"]
          : ["triceratops", "stegosaurus", "brachiosaurus", "pteranodon"];
  return hostile
    ? ["security_drone", "scrap_hound", "chrome_sentinel"]
    : ["courier_bot", "maintenance_drone", "neon_citizen"];
}
export function spawnEraPopulation(
  g,
  createEntity,
  { initial = false, hostile = false } = {},
) {
  const era = activeEra(g.world);
  if (era === "present" || g.dimension !== "overworld") return 0;
  if (hostile && g.difficulty === "peaceful") return 0;
  if (!initial && g.tickCount % (hostile ? 180 : 120) !== 0) return 0;
  const living = g.entities.filter(
      (e) =>
        e.hp > 0 &&
        MOB_INFO[e.type]?.era === era &&
        HOSTILE_TYPES.has(e.type) === hostile,
    ),
    cap = hostile ? 10 : 32;
  if (living.length >= cap) return 0;
  const max = Math.min(initial ? 10 : 3, cap - living.length),
    p = g.player,
    s = g.world.seedInt;
  let added = 0;
  for (let attempt = 0; attempt < 60 && added < max; attempt++) {
    const a = hash(g.tickCount, attempt + 130, 1, s) * Math.PI * 2,
      r = (initial ? 14 : 22) + hash(g.tickCount, attempt, 2, s) * 23,
      x = Math.floor(p.x + Math.sin(a) * r),
      z = Math.floor(p.z + Math.cos(a) * r),
      t = g.world.terrain(x, z);
    if (t.h <= SEA || Math.abs(t.h - p.y) > 70) continue;
    const pool = eraCreaturePool(era, t.biome, hostile),
      type = pool[(attempt + Math.floor(g.tickCount / 120)) % pool.length],
      m = MOB_INFO[type];
    let y = null;
    for (let dy = 1; dy < 18; dy++) {
      const yy = t.h + dy;
      if (
        !g.world.solid(x, yy - 1, z) ||
        BLOCKS[g.world.get(x, yy - 1, z)]?.fluid
      )
        continue;
      const candidate = { x: x + 0.5, y: yy + 0.02, z: z + 0.5 };
      if (!collides(g.world, candidate, m.height, m.width)) {
        y = yy + 0.02;
        break;
      }
    }
    if (y == null) continue;
    const e = createEntity(g, type, x, z);
    e.y = y;
    if (m.flying) {
      e.flyHome = y + 3;
      e.y += 3;
      if (collides(g.world, e, m.height, m.width)) continue;
    }
    if (
      [p, ...g.entities].some(
        (v) =>
          v.hp !== 0 &&
          Math.hypot(v.x - e.x, v.z - e.z) <
            (m.width + (MOB_INFO[v.type]?.width || 0.6)) / 2 + 0.6,
      )
    )
      continue;
    e.era = era;
    g.entities.push(e);
    added++;
  }
  return added;
}
export function filterEraEntities(entities, era, dimension="overworld") {
  if (era === "present" || dimension!=="overworld") return entities;
  return entities.filter(
    (e) =>
      MOB_INFO[e.type]?.era === era ||
      e.type === "boat" ||
      e.owner ||
      e.tamed ||
      e.customName ||
      e.name ||
      e.persistent,
  );
}
export function eraEntityLoot(g, e, dropItem) {
  const info = MOB_INFO[e.type];
  if (!info?.era) return false;
  if (e.eraLootDropped) return true;
  e.eraLootDropped = true;
  const drops =
    info.era === "future"
      ? [
          ["chrome_scrap", e.type === "chrome_sentinel" ? 4 : 1 + (e.age % 2)],
          ...(e.type.includes("drone") || e.type === "chrome_sentinel"
            ? [["circuit_board", 1]]
            : []),
        ]
      : e.type === "pteranodon"
        ? [
            ["feather", 2],
            ["raw_meat", 1],
          ]
        : e.type === "mammoth"
          ? [
              ["leather", 3],
              ["raw_meat", 4],
            ]
          : e.type === "brachiosaurus"
            ? [
                ["ancient_fossil", 2],
                ["raw_meat", 5],
              ]
            : [
                ["ancient_fossil", 1],
                ["raw_meat", 2],
              ];
  for (const [id, count] of drops)
    dropItem(g, makeStack(id, count), e.x, e.y + 0.5, e.z);
  return true;
}
export function eraEnemyCombat(g, e, target, distance) {
  if (e.type !== "security_drone") return false;
  if (
    distance < 22 &&
    distance > 3 &&
    Math.abs(target.y - e.y) < 12 &&
    combatClear(g.world, e, target) &&
    !e.eraShot
  ) {
    e.eraShot = 42;
    const dy = target.y + 0.9 - (e.y + 0.5),
      dx = target.x - e.x,
      dz = target.z - e.z,
      n = Math.hypot(dx, dy, dz) || 1;
    (g.hostileProjectiles ||= []).push({
      id: "pulse:" + e.id + ":" + e.age,
      x: e.x,
      y: e.y + 0.5,
      z: e.z,
      vx: (dx / n) * 1.05,
      vy: (dy / n) * 1.05,
      vz: (dz / n) * 1.05,
      age: 0,
      damage: 5,
      source: e.id,
      sourceType: e.type,
      arcane: true,
    });
    playWorldSound(g, "pulse", e);
    e.attack = 0.7;
  }
  if (e.eraShot > 0) e.eraShot--;
  return distance < 7;
}
export function tickEraFlier(g, e) {
  const info = MOB_INFO[e.type];
  if (!info?.era || !info.flying) return false;
  e.home ||= { x: e.x, y: e.y, z: e.z };
  const hostile = HOSTILE_TYPES.has(e.type),
    p = g.player,
    target =
      hostile && g.mode !== "creative" && Math.hypot(p.x - e.x, p.z - e.z) < 40
        ? p
        : null;
  const dest = target || {
      x: e.home.x + Math.sin(e.age / 90) * 13,
      z: e.home.z + Math.cos(e.age / 90) * 13,
    },
    dx = dest.x - e.x,
    dz = dest.z - e.z,
    d = Math.hypot(dx, dz) || 1;
  const altitude =
      Math.max(
        g.world.terrain(e.x, e.z).h + 4,
        g.world.skyHeight(e.x, e.z) + 3,
      ) +
      Math.sin(e.age / 24) * 0.6,
    retreat = target && d < 8,
    sign = retreat ? -1 : 1;
  e.yaw = Math.atan2(-dx, -dz);
  e.vx = (dx / d) * info.speed * sign;
  e.vz = (dz / d) * info.speed * sign;
  // Floating creatures use the same solid-world collision as ground creatures.
  const dt = 0.05;
  const next = {
    x: e.x + e.vx * dt,
    y: e.y + Math.max(-0.11, Math.min(0.11, (altitude - e.y) * 0.04)),
    z: e.z + e.vz * dt,
  };
  if (!collides(g.world, next, info.height, info.width)) {
    e.x = next.x;
    e.y = next.y;
    e.z = next.z;
  } else {
    const up = { x: e.x, y: e.y + 0.08, z: e.z };
    if (!collides(g.world, up, info.height, info.width)) e.y = up.y;
  }
  e.speed = info.speed;
  e.onGround = false;
  if (target) eraEnemyCombat(g, e, target, d);
  if (e.age % 180 === 0) g.audio?.voice?.(g, e, "idle");
  return true;
}
