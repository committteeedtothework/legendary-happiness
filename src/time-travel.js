import { B, BLOCKS, MIN_Y, MAX_Y } from "./data.js";
import { exportRealm, realmState, restoreRealm } from "./realms.js";
export const TIME_ERAS = Object.freeze(["past", "present", "future"]);
export const TIME_STONE_COST = 3;
const clone = (x) => JSON.parse(JSON.stringify(x));
export const emptyTimeRecord = () => ({
  version: 1,
  era: "present",
  seed: null,
  archives: {},
});
export function restoreTimeRecord(raw) {
  if (raw == null) return emptyTimeRecord();
  if (
    raw.version !== 1 ||
    !TIME_ERAS.includes(raw.era) ||
    !raw.archives ||
    typeof raw.archives !== "object"
  )
    return null;
  const r = emptyTimeRecord();
  r.era = raw.era;
  r.seed = raw.seed == null ? null : String(raw.seed);
  for (const era of TIME_ERAS)
    if (raw.archives[era]) {
      const a = raw.archives[era];
      if (
        !a.realms?.overworld ||
        !Number.isFinite(a.time) ||
        a.time < 0 ||
        a.time > 1e12 ||
        ![a.position?.x, a.position?.y, a.position?.z].every(Number.isFinite)
      )
        return null;
      if (
        Object.keys(a.realms).some(
          (d) => !["overworld", "cinderwild", "end"].includes(d),
        )
      )
        return null;
      r.archives[era] = clone(a);
    }
  return r;
}
export function captureTimeline(g) {
  const realms = { ...g.realms, [g.dimension]: realmState(g) };
  return clone({
    realms: Object.fromEntries(
      Object.entries(realms).map(([d, state]) => [d, exportRealm(state)]),
    ),
    time: g.time,
    position: {
      x: g.player.x,
      y: g.player.y,
      z: g.player.z,
      yaw: g.player.yaw,
      pitch: g.player.pitch,
    },
    spawn: g.spawn,
    portalLinks: g.portalLinks || {},
    lastDeath: g.lastDeath,
  });
}
export function initialTimelines(source, current = "present") {
  const archives = {};
  for (const era of TIME_ERAS) {
    const a = clone(source);
    if (era !== current)
      a.time =
        era === "past"
          ? Math.max(0, Math.floor(source.time / 24000) - 7) * 24000 + 1000
          : (Math.floor(source.time / 24000) + 7) * 24000 + 18000;
    archives[era] = a;
  }
  return archives;
}
export function safeTimeArrival(w, p) {
  const hazardous = (id) =>
    !BLOCKS[id] ||
    !!BLOCKS[id].fluid ||
    [B.fire, B.lava, B.portal, B.cactus, B.magma_block].includes(id);
  const tryAt = (x, y, z) => {
    if (y < MIN_Y + 1 || y > MAX_Y - 2) return null;
    if (!w.solid(x, y - 1, z) || hazardous(w.get(x, y - 1, z))) return null;
    for (let h = 0; h < 2; h++) {
      const id = w.get(x, y + h, z);
      if (BLOCKS[id]?.solid || hazardous(id)) return null;
    }
    return { x: x + 0.5, y: y + 0.02, z: z + 0.5 };
  };
  for (let radius = 0; radius <= 8; radius += 2)
    for (let i = 0; i < (radius ? 12 : 1); i++) {
      const a = (i / 12) * Math.PI * 2,
        x = Math.floor(p.x + Math.sin(a) * radius),
        z = Math.floor(p.z + Math.cos(a) * radius);
      const y0 = Math.min(MAX_Y - 2, Math.floor(p.y));
      for (let d = 0; d <= 8; d++)
        for (const y of d ? [y0 + d, y0 - d] : [y0]) {
          const q = tryAt(x, y, z);
          if (q) return q;
        }
      const terrain = tryAt(x, Math.max(MIN_Y + 1, w.terrain(x, z).h + 1), z);
      if (terrain) return terrain;
    }
  throw Error(
    "The arrival area is blocked. Clear some space before traveling.",
  );
}
export function countTimeStones(inventory) {
  return inventory.slots.reduce(
    (n, s) => n + (s?.id === "time_stone" ? s.count : 0),
    0,
  );
}
export function consumeTimeStones(inventory, count = TIME_STONE_COST) {
  if (countTimeStones(inventory) < count) return false;
  for (let i = 0; i < inventory.slots.length && count; i++) {
    const s = inventory.slots[i];
    if (s?.id !== "time_stone") continue;
    const n = Math.min(count, s.count);
    inventory.consume(i, n);
    count -= n;
  }
  return true;
}
