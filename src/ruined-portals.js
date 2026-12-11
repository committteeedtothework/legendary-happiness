import { B, SEA } from "./data.js";
import { hash } from "./random.js";
export function ruinedPortalSite(w, rx, rz) {
  if (
    w.dimension !== "overworld" ||
    ["past", "future"].includes(w.era) ||
    hash(rx, 91, rz, w.seedInt + 81034) > 0.58
  )
    return null;
  const x =
      rx * 192 + 24 + Math.floor(hash(rx, 92, rz, w.seedInt + 81034) * 9) * 16,
    z =
      rz * 192 + 24 + Math.floor(hash(rx, 93, rz, w.seedInt + 81034) * 9) * 16,
    t = w.terrain(x, z);
  if (t.h <= SEA + 2 || t.h > 180 || t.village || t.structure || t.palm)
    return null;
  if (
    Math.max(
      ...[-3, 3].flatMap((dx) =>
        [-3, 3].map((dz) => w.terrain(x + dx, z + dz).h),
      ),
    ) -
      Math.min(
        ...[-3, 3].flatMap((dx) =>
          [-3, 3].map((dz) => w.terrain(x + dx, z + dz).h),
        ),
      ) >
    5
  )
    return null;
  return { id: `ruined-portal:${rx},${rz}`, x, y: t.h + 1, z, rx, rz };
}
export function ruinedPortalLoot(w, s) {
  const pool = [
      "golden_helmet",
      "golden_chestplate",
      "golden_leggings",
      "golden_boots",
      "golden_sword",
      "golden_axe",
      "gold_ingot",
    ],
    slots = Array(27).fill(null);
  slots[0] = {
    id: "obsidian",
    count: 1 + Math.floor(hash(s.rx, 95, s.rz, w.seedInt + 81034) * 3),
  };
  for (let n = 0; n < 2; n++) {
    const id =
      pool[
        Math.floor(hash(s.rx, n + 96, s.rz, w.seedInt + 81034) * pool.length)
      ];
    slots[3 + n * 7] = {
      id,
      count:
        id === "gold_ingot"
          ? 1 + Math.floor(hash(s.rx, 110 + n, s.rz, w.seedInt + 81034) * 2)
          : 1,
    };
  }
  return { type: "chest", ruinedPortal: s.id, slots };
}
export function visibleRuinedPortal(w, rx, rz) {
  const s = ruinedPortalSite(w, rx, rz);
  if (!s) return null;
  if (!w.ruinedPortals?.[s.id]) {
    const chunk = `${Math.floor(s.x / 16)},${Math.floor(s.z / 16)}`;
    if (
      (w.editChunks.get(chunk) || []).some(
        ([x, y, z]) =>
          Math.abs(x - s.x) <= 5 &&
          Math.abs(z - s.z) <= 5 &&
          y > s.y - 4 &&
          y < s.y + 8,
      )
    )
      return null;
    if (
      (w.protectedAreas || []).some(
        (a) =>
          Math.hypot((a.x ?? 0) - s.x, (a.z ?? 0) - s.z) < (a.radius || 16) + 8,
      )
    )
      return null;
  }
  return s;
}

export function ruinedPortalBlocks(w, s, set) {
  for (let dz = -3; dz <= 3; dz++)
    for (let dx = -4; dx <= 4; dx++)
      if (Math.abs(dx) + Math.abs(dz) < 7) {
        for (let dy = -3; dy < 0; dy++)
          set(dx, dy, dz, dy === -1 ? B.mossy_stone_bricks : B.stone_bricks);
        for (let dy = 0; dy <= 5; dy++) set(dx, dy, dz, B.air);
        if (hash(dx, 0, dz, w.seedInt + s.rx) > 0.83) set(dx, 0, dz, B.cobble);
      }
  // Deliberate missing frame pieces: never a complete naturally lit portal.
  for (let u = 0; u < 4; u++) set(u - 2, 0, 0, B.obsidian);
  for (let v = 1; v <= 3; v++)
    set(-2, v, 0, v === 2 ? B.crying_obsidian : B.obsidian);
  set(1, 1, 0, B.obsidian);
  set(1, 2, 0, B.crying_obsidian);
  set(-2, 4, 0, B.obsidian);
  set(-1, 4, 0, B.obsidian);
  for (let x = -1; x <= 0; x++)
    for (let y = 1; y <= 3; y++) set(x, y, 0, B.air);
  set(3, 0, 2, B.chest);
}

export function generateRuinedPortals(w, c, put) {
  const rx = Math.floor((c.cx * 16) / 192),
    rz = Math.floor((c.cz * 16) / 192),
    s = visibleRuinedPortal(w, rx, rz);
  if (!s || Math.floor(s.x / 16) !== c.cx || Math.floor(s.z / 16) !== c.cz)
    return;
  w.ruinedPortals ||= {};
  w.ruinedPortals[s.id] ||= { x: s.x, y: s.y, z: s.z };
  ruinedPortalBlocks(w, s, (x, y, z, id) =>
    put(s.x + x - c.cx * 16, s.y + y, s.z + z - c.cz * 16, id));
  const key = `${s.x + 3},${s.y},${s.z + 2}`;
  if (!w.containers[key] && !w.edits.has(key))
    w.containers[key] = ruinedPortalLoot(w, s);
}
