import { B, MIN_Y } from "./data.js";
export const HEAVEN_Y = 128;
export const HEAVEN_SPAWN = Object.freeze({ x: 0.5, y: 129.02, z: 23.5 });
export const HEAVEN_GATE = Object.freeze({ x: 0.5, y: 129, z: 30.5 });
export const HEAVEN_JESUS = Object.freeze({ x: 0.5, y: 129, z: -19.5 });
const islands = [
  [0, 0, 39],
  [70, 0, 22],
  [-70, 0, 22],
  [0, -70, 23],
  [0, 70, 22],
];
export function heavenColumn(x, z) {
  let depth = 0;
  for (const [cx, cz, r] of islands) {
    const d = Math.hypot(x - cx, z - cz);
    if (d < r)
      depth = Math.max(depth, Math.min(9, 2 + Math.floor((r - d) * 0.45)));
  }
  const bridge =
    (Math.abs(x) <= 2 && Math.abs(z) <= 70) ||
    (Math.abs(z) <= 2 && Math.abs(x) <= 70);
  if (bridge) depth = Math.max(depth, 3);
  return {
    h: depth ? HEAVEN_Y : MIN_Y,
    depth,
    bridge,
    biome: "heaven",
    void: !depth,
    river: 1,
    land: 1,
  };
}
export function generateHeaven(world, chunk) {
  const { cx, cz, data } = chunk,
    ox = cx * 16,
    oz = cz * 16;
  const put = (x, y, z, id) => {
    const lx = x - ox,
      lz = z - oz;
    if (lx < 0 || lx >= 16 || lz < 0 || lz >= 16) return;
    data[(y - MIN_Y) * 256 + lz * 16 + lx] = id;
    chunk.maxY = Math.max(chunk.maxY, y);
  };
  const box = (x, y, z, w, h, d, id) => {
    for (let zz = Math.max(z, oz); zz < Math.min(z + d, oz + 16); zz++)
      for (let xx = Math.max(x, ox); xx < Math.min(x + w, ox + 16); xx++)
        for (let yy = y; yy < y + h; yy++) put(xx, yy, zz, id);
  };
  for (let z = oz; z < oz + 16; z++)
    for (let x = ox; x < ox + 16; x++) {
      const t = heavenColumn(x, z);
      if (t.void) continue;
      for (let y = HEAVEN_Y - t.depth + 1; y < HEAVEN_Y; y++)
        put(x, y, z, B.wool);
      const garden = !t.bridge && Math.abs(x) > 5 && z > -6;
      put(
        x,
        HEAVEN_Y,
        z,
        garden
          ? B.grass
          : Math.abs(x) % 12 === 0 || Math.abs(z) % 12 === 0
            ? B.gold_block
            : B.quartz_block,
      );
      if (garden && (x * 31 + z * 17) % 23 === 0)
        put(x, HEAVEN_Y + 1, z, B.poppy);
    }
  // Open colonnade: broad entrance, connected columns and a sunlit roof.
  box(-12, 128, -28, 25, 1, 25, B.quartz_block);
  for (const x of [-11, 11])
    for (const z of [-26, -18, -10, -4]) {
      box(x - 1, 129, z - 1, 3, 1, 3, B.quartz_block);
      box(x, 130, z, 1, 9, 1, B.quartz_block);
      box(x - 1, 139, z - 1, 3, 1, 3, B.gold_block);
    }
  box(-13, 140, -29, 27, 1, 27, B.quartz_block);
  box(-12, 141, -28, 25, 1, 25, B.quartz_block);
  box(-13, 140, -29, 27, 1, 1, B.gold_block);
  box(-13, 140, -3, 27, 1, 1, B.gold_block);
  // Skylight and a shallow dais behind the host.
  box(-5, 140, -23, 11, 2, 12, B.glass);
  box(-3, 129, -23, 7, 1, 3, B.quartz_block);
  // The return arch remains distinguishable from ordinary dimensional portals.
  for (const x of [-3, 3]) box(x, 129, 30, 1, 5, 1, B.quartz_block);
  box(-3, 134, 30, 7, 1, 1, B.gold_block);
  box(-4, 128, 29, 9, 1, 4, B.gold_block);
  // Gardens, fountains and small pavilions reward exploring the linked islands.
  for (const side of [-1, 1]) {
    const x = side * 22;
    box(x - 4, 129, 4, 9, 1, 9, B.quartz_block);
    box(x - 3, 129, 5, 7, 1, 7, B.water);
    box(x, 130, 8, 1, 3, 1, B.quartz_block);
    box(x - 1, 133, 7, 3, 1, 3, B.sea_lantern);
  }
  for (const [cx, cz] of islands.slice(1)) {
    box(cx - 5, 129, cz - 5, 11, 1, 11, B.quartz_block);
    for (const dx of [-4, 4])
      for (const dz of [-4, 4])
        box(cx + dx, 130, cz + dz, 1, 5, 1, B.quartz_block);
    box(cx - 6, 135, cz - 6, 13, 1, 13, B.quartz_block);
    box(cx - 5, 136, cz - 5, 11, 1, 11, B.gold_block);
    for (const dx of [-12, 12]) {
      box(cx + dx, 129, cz, 1, 4, 1, B.log);
      box(cx + dx - 2, 132, cz - 2, 5, 2, 5, B.leaves);
    }
  }
  // Edits are deliberately unavailable in this peaceful exploration realm.
  return chunk;
}
