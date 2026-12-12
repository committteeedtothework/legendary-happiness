import { B, MAX_Y, SEA } from "./data.js";
import { playerEye } from "./player-body.js";
import { psychicEnabled } from "./psychic-state.js";
import { psychicSiteLayout, psychicSiteNames } from "./psychic-site-layouts.js";
import { hash } from "./random.js";
import { protectedPoint, standVisible } from "./stand-abilities.js";
import { weatherColumnLoaded } from "./weather-spatial.js";
import { ruleEnabled } from "./world-rules.js";

const officeKey = "psychic:office";
const siteKey = (signal) => `psychic:site:${signal.id}`;
const appendablePlants = new Set([B.air, B.wild_grass, B.poppy, B.cornflower]);
const naturalGround = new Set([
  B.grass,
  B.dirt,
  B.stone,
  B.sand,
  B.gravel,
  B.snow,
  B.sandstone,
  B.clay,
]);
const eligible = (g) =>
  psychicEnabled(g) &&
  !g.multiplayer?.isGuest &&
  ruleEnabled(g, "psychicSites") &&
  g.player.health > 0 &&
  !g.player.multiplayerAway;

export function psychicOffice(g) {
  if (!psychicEnabled(g)) return null;
  const office = g.world.settlements?.[officeKey];
  if (
    office?.kind !== "office" ||
    ![office.x, office.y, office.z].every(Number.isSafeInteger)
  )
    return null;
  return office;
}

// The threshold is the interior edge of the entrance wall. The porch and
// roof overhang are exterior even though they share the office footprint.
export function insidePsychicOffice(g) {
  const office = psychicOffice(g);
  const p = g.player;
  if (!office || !p) return false;
  const x = Math.floor(p.x) - office.x;
  const z = Math.floor(p.z) - office.z;
  if (
    Math.abs(x) > 3 ||
    Math.abs(z) > 2 ||
    p.y < office.y - 0.06 ||
    p.y >= office.y + 4 + Math.floor((5 - Math.abs(x)) / 2)
  )
    return false;
  const roof = office.y + 4 + Math.floor((5 - Math.abs(x)) / 2);
  return (
    weatherColumnLoaded(g.world, p.x, p.z) && g.world.solid(p.x, roof, p.z)
  );
}

function placeSite(g, key, kind, cx, cz) {
  const world = g.world;
  const x = cx * 16 + 8,
    z = cz * 16 + 8;
  if (!weatherColumnLoaded(world, x, z)) return null;
  // Sites and foundations fit a single ready chunk. Reject player edits, even
  // when an edit is air, and leave space between this site and nearby players.
  if (
    (world.editChunks?.get(`${cx},${cz}`) || []).some(
      ([ex, , ez]) => Math.abs(ex - x) <= 6 && Math.abs(ez - z) <= 6,
    )
  )
    return null;
  const layout = psychicSiteLayout(kind, world.seedInt);
  const columns = new Map();
  let high = -Infinity,
    low = Infinity;
  for (const part of layout) {
    const column = `${part.x},${part.z}`;
    if (columns.has(column)) {
      if (part.y === -1) columns.get(column).foundation = true;
      continue;
    }
    const bx = x + part.x,
      bz = z + part.z;
    const terrain = world.terrain(bx, bz);
    if (
      terrain.h <= SEA ||
      terrain.h > MAX_Y - 11 ||
      terrain.village ||
      terrain.structure ||
      terrain.palm ||
      protectedPoint(g, { x: bx, z: bz })
    )
      return null;
    high = Math.max(high, terrain.h);
    low = Math.min(low, terrain.h);
    if (high - low > 2 || !naturalGround.has(world.get(bx, terrain.h, bz)))
      return null;
    columns.set(column, {
      x: bx,
      z: bz,
      ground: terrain.h,
      foundation: part.y === -1,
    });
  }
  const front = world.terrain(x, z - 5).h;
  if (
    Math.abs(front - high) > 1 ||
    !naturalGround.has(world.get(x, front, z - 5)) ||
    !appendablePlants.has(world.get(x, front + 1, z - 5)) ||
    !appendablePlants.has(world.get(x, front + 2, z - 5))
  )
    return null;
  const y = high + 1;
  if (
    [
      g.player,
      ...(g.multiplayer?.occupants?.() || []),
      ...(g.entities || []),
    ].some(
      (p) =>
        p.health !== 0 &&
        p.hp !== 0 &&
        p.y < y + 9 &&
        p.y > low - 2 &&
        Math.abs(p.x - x) < 7 &&
        Math.abs(p.z - z) < 7,
    )
  )
    return null;
  // Preflight the entire volume before making any changes. Trees, ruins,
  // containers, and other natural features are handled by trying another site.
  for (const column of columns.values()) {
    for (let by = column.ground + 1; by <= y + 8; by++) {
      if (!appendablePlants.has(world.get(column.x, by, column.z))) return null;
    }
  }
  for (const column of columns.values())
    if (column.foundation)
      for (let by = column.ground + 1; by < y - 1; by++)
        world.set(column.x, by, column.z, B.cobble);
  for (const b of layout) world.set(x + b.x, y + b.y, z + b.z, b.id);
  const record = { kind, x, y, z };
  (world.settlements ||= {})[key] = record;
  return record;
}

export function tickPsychicOffice(g, preparing = false) {
  if (
    !eligible(g) ||
    (!preparing && g.tickCount % 80 !== 0) ||
    psychicOffice(g)
  )
    return null;
  const { x, z } = g.player;
  const cx = Math.floor(x / 16),
    cz = Math.floor(z / 16);
  const candidates = [];
  for (let dz = -2; dz <= 2; dz++)
    for (let dx = -2; dx <= 2; dx++) {
      const near = Math.hypot((cx + dx) * 16 + 8 - x, (cz + dz) * 16 + 8 - z);
      if (near >= 14 && near <= 50)
        candidates.push({ cx: cx + dx, cz: cz + dz, near });
    }
  candidates.sort((a, b) => a.near - b.near);
  const offset = preparing ? 0 : (g.tickCount / 80) * 4;
  const attempts = preparing
    ? candidates.length
    : Math.min(4, candidates.length);
  for (let n = 0; n < attempts; n++) {
    const candidate = candidates[(offset + n) % candidates.length];
    const office = placeSite(
      g,
      officeKey,
      "office",
      candidate.cx,
      candidate.cz,
    );
    if (office) {
      if (!preparing)
        g.ui?.toast?.(`Spirits and Such · ${office.x}, ${office.z - 4}`);
      return office;
    }
  }
  return null;
}

export function psychicSiteForSignal(g, signal) {
  const site = g.world.settlements?.[siteKey(signal)];
  if (
    !site ||
    site.kind === "office" ||
    !Object.hasOwn(psychicSiteNames, site.kind) ||
    ![site.x, site.y, site.z].every(Number.isSafeInteger)
  )
    return null;
  return site;
}
export function discoverPsychicSite(g, signal) {
  if (!eligible(g)) return null;
  const existing = psychicSiteForSignal(g, signal);
  if (existing) return existing;
  const chance = ruleEnabled(g, "frequentPsychicSites") ? 1 : 0.65;
  const [rx, rz] = signal.id.split(",").map(Number);
  if (hash(rx, 922, rz, g.world.seedInt) >= chance) return null;
  const variants = ["haunting", "claw", "shrine"];
  const kind =
    variants[Math.floor(hash(rx, 688, rz, g.world.seedInt) * variants.length)];
  const cx = Math.floor(signal.x / 16),
    cz = Math.floor(signal.z / 16);
  for (const [dx, dz] of [
    [0, 0],
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ]) {
    const site = placeSite(g, siteKey(signal), kind, cx + dx, cz + dz);
    if (site) {
      g.ui?.toast?.(`${psychicSiteNames[kind]} · ${site.x}, ${site.z - 4}`);
      return site;
    }
  }
  return null;
}

export function officeConsultant(g) {
  const office = psychicOffice(g);
  if (
    !office ||
    Math.hypot(office.x - g.player.x, office.z - g.player.z) > 48 ||
    !weatherColumnLoaded(g.world, office.x, office.z) ||
    g.world.get(office.x, office.y, office.z + 1) !== B.bookshelf ||
    !g.world.solid(office.x, office.y - 1, office.z + 2) ||
    g.world.solid(office.x, office.y, office.z + 2) ||
    g.world.solid(office.x, office.y + 1, office.z + 2)
  )
    return null;
  return {
    id: "psychic:reigen",
    type: "psychic_reigen",
    x: office.x + 0.5,
    y: office.y,
    z: office.z + 2.5,
    yaw: 0,
    hp: 1,
    age: 0,
  };
}

export function targetsPsychicOffice(g) {
  const reigen = officeConsultant(g);
  if (!reigen) return false;
  const p = g.player;
  const t = g.target;
  // The desk also offers an interaction when the player looks down.
  if (
    t?.id === B.bookshelf &&
    t.x === Math.floor(reigen.x) &&
    t.y === reigen.y &&
    t.z === Math.floor(reigen.z) - 1 &&
    t.distance <= 4.5
  )
    return true;
  const eye = { x: p.x, y: p.y + playerEye(p), z: p.z };
  const center = { x: reigen.x, y: reigen.y + 1.23, z: reigen.z };
  const dx = center.x - eye.x,
    dy = center.y - eye.y,
    dz = center.z - eye.z;
  const distance = Math.hypot(dx, dy, dz);
  if (distance <= 0.1 || distance > 4.5) return false;
  const c = Math.cos(p.pitch);
  const along =
    -Math.sin(p.yaw) * c * dx +
    Math.sin(p.pitch) * dy -
    Math.cos(p.yaw) * c * dz;
  return (
    along > 0 &&
    distance ** 2 - along ** 2 < 0.48 ** 2 &&
    standVisible(g.world, eye, center)
  );
}
