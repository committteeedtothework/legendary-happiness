import { B, BLOCKS, MIN_Y, MAX_Y, SEA } from "./data.js";
import { hash, noise2 } from "./random.js";
export const activeEra = (w) =>
  w?.dimension === "overworld" && ["past", "future"].includes(w.era)
    ? w.era
    : "present";
export function eraTerrain(w, t, x, z) {
  const era = activeEra(w);
  if (era === "present") return t;
  const biome =
    era === "past"
      ? t.h <= SEA + 2
        ? "prehistoric_coast"
        : ["alpine", "snowy_taiga", "stony_peaks"].includes(t.biome)
          ? "amber_highlands"
          : ["desert", "badlands", "savanna"].includes(t.biome)
            ? "volcanic_steppe"
            : ["marsh", "mangrove_swamp"].includes(t.biome)
              ? "primordial_wetlands"
              : "fern_jungle"
      : t.h <= SEA + 2
        ? "neon_coast"
        : noise2(x / 220, z / 220, w.seedInt + 41042) > 0.63
          ? "reclaimed_gardens"
          : cityAt(w, x, z)
            ? "neon_metropolis"
            : "chrome_badlands";
  return {
    ...t,
    biome,
    canonicalBiome: t.biome,
    village: null,
    structure: null,
  };
}
export function citySites(w, x, z, radius = 0) {
  if (activeEra(w) !== "future") return [];
  const out = [],
    spacing = 192;
  for (
    let rz = Math.floor((z - radius - 55) / spacing);
    rz <= Math.floor((z + radius + 55) / spacing);
    rz++
  )
    for (
      let rx = Math.floor((x - radius - 55) / spacing);
      rx <= Math.floor((x + radius + 55) / spacing);
      rx++
    ) {
      if (hash(rx, 20, rz, w.seedInt + 71034) > 0.83) continue;
      const sx =
          rx * spacing +
          48 +
          Math.floor(hash(rx, 21, rz, w.seedInt + 71034) * 6) * 16,
        sz =
          rz * spacing +
          48 +
          Math.floor(hash(rx, 22, rz, w.seedInt + 71034) * 6) * 16;
      const t = w.baseTerrain(sx, sz);
      if (t.h < SEA + 5 || t.h > 150) continue;
      out.push({ id: `city:${rx},${rz}`, x: sx, z: sz, y: t.h, rx, rz });
    }
  return out;
}
export function cityAt(w, x, z) {
  return (
    citySites(w, x, z).find(
      (s) => Math.abs(x - s.x) <= 45 && Math.abs(z - s.z) <= 45,
    ) || null
  );
}
export function cityBuildings(w, site) {
  const out = [];
  for (let iz = -2; iz <= 2; iz++)
    for (let ix = -2; ix <= 2; ix++) {
      if (!ix || !iz) continue;
      const x = site.x + ix * 16 - 5,
        z = site.z + iz * 16 - 5,
        size = 10,
        h =
          16 +
          Math.floor(
            hash(site.rx * 7 + ix, 32, site.rz * 7 + iz, w.seedInt + 71034) * 7,
          ) *
            5;
      const corners = [
        [x, z],
        [x + size, z],
        [x, z + size],
        [x + size, z + size],
      ].map(([a, b]) => w.baseTerrain(a, b).h);
      if (
        Math.max(...corners) - Math.min(...corners) > 9 ||
        Math.min(...corners) < SEA + 1
      )
        continue;
      out.push({
        x,
        z,
        y: Math.max(...corners) + 1,
        w: size,
        d: size,
        h,
        neon: (ix + iz) % 2 ? B.neon_cyan : B.neon_magenta,
      });
    }
  return out;
}
export function eraSurface(w, t) {
  return activeEra(w) === "past"
    ? t.biome === "volcanic_steppe"
      ? B.basalt
      : t.h <= SEA + 2
        ? B.sand
        : B.prehistoric_turf
    : t.h <= SEA + 2
      ? B.gravel
      : t.biome === "reclaimed_gardens"
        ? B.neon_turf
        : B.circuit_soil;
}
const pastTreeDensity = (biome) => biome === "fern_jungle" ? 0.018 : biome === "primordial_wetlands" ? 0.012 : 0.004;
const pastTreeHeight = (x, z, seed) => 6 + Math.floor(hash(x, 55, z, seed + 43034) * 7);

export function prehistoricTreeAt(w, x, z) {
  const roll = hash(x, 54, z, w.seedInt + 43034);
  if (roll >= 0.018) return null;
  const t = w.terrain(x, z);
  if (t.h <= SEA + 1 || roll >= pastTreeDensity(t.biome)) return null;
  return { ground: t.h, height: pastTreeHeight(x, z, w.seedInt), tiered: t.biome === "amber_highlands" };
}

export function generateEraChunk(w, c, { carve, ores }) {
  const index = (x, y, z) => (y - MIN_Y) * 256 + z * 16 + x,
    { cx, cz, data, key } = c,
    s = w.seedInt,
    era = activeEra(w);
  const put = (x, y, z, id) => {
    if (x < 0 || x >= 16 || z < 0 || z >= 16 || y < MIN_Y || y > MAX_Y) return;
    data[index(x, y, z)] = id;
    c.maxY = Math.max(c.maxY, y);
    if (BLOCKS[id]?.light)
      w.generatedLights.add(`${cx * 16 + x},${y},${cz * 16 + z}`);
  };
  const global = (x, y, z, id) => put(x - cx * 16, y, z - cz * 16, id);
  for (let z = 0; z < 16; z++)
    for (let x = 0; x < 16; x++) {
      const wx = cx * 16 + x,
        wz = cz * 16 + z,
        t = w.terrain(wx, wz),
        top = eraSurface(w, t);
      for (
        let y = w.surfaceOnly ? Math.max(MIN_Y, t.h - 18) : MIN_Y;
        y <= Math.max(t.h, SEA);
        y++
      )
        put(
          x,
          y,
          z,
          y === MIN_Y
            ? B.bedrock
            : y > t.h
              ? B.water
              : y === t.h
                ? top
                : y > t.h - 4
                  ? era === "past"
                    ? B.prehistoric_soil
                    : B.circuit_soil
                  : B.stone,
        );
    }
  if (!w.surfaceOnly) {
    carve(w, c, put);
    ores(w, c, put);
    for (let z = 0; z < 16; z++)
      for (let x = 0; x < 16; x++) {
        const wx = cx * 16 + x,
          wz = cz * 16 + z,
          h = w.terrain(wx, wz).h;
        for (let y = Math.max(MIN_Y + 4, h - 65); y < h - 4; y++) {
          if (
            data[index(x, y, z)] !== B.stone &&
            data[index(x, y, z)] !== B.deepslate
          )
            continue;
          const n = hash(
            Math.floor(wx / 2),
            Math.floor(y / 2),
            Math.floor(wz / 2),
            s + 43034,
          );
          if (n < (era === "past" ? 0.018 : 0.025))
            put(
              x,
              y,
              z,
              era === "past"
                ? n < 0.009
                  ? B.amber_ore
                  : B.fossil_stone
                : B.chrome_ore,
            );
        }
      }
  }
  if (era === "past") {
    for (let az = -7; az < 23; az++)
      for (let ax = -7; ax < 23; ax++) {
        const wx = cx * 16 + ax,
          wz = cz * 16 + az,
          t = w.terrain(wx, wz);
        if (t.h <= SEA + 1) continue;
        const n = hash(wx, 54, wz, s + 43034);
        if (n < pastTreeDensity(t.biome)) {
          const height = pastTreeHeight(wx, wz, s);
          for (let dy = 1; dy <= height; dy++)
            put(ax, t.h + dy, az, B.cycad_log);
          if (t.biome === "amber_highlands") {
            for (let dy = 2; dy <= height; dy += 2) {
              const r = Math.max(1, Math.ceil((height - dy) / 3));
              for (let dz = -r; dz <= r; dz++)
                for (let dx = -r; dx <= r; dx++)
                  if (Math.abs(dx) + Math.abs(dz) <= r + 1)
                    put(ax + dx, t.h + dy, az + dz, B.cycad_leaves);
            }
          } else
            for (let arm = 0; arm < 8; arm++) {
              const a = (arm * Math.PI) / 4;
              for (let r = 1; r <= 5; r++) {
                const dx = Math.round(Math.sin(a) * r),
                  dz = Math.round(Math.cos(a) * r);
                put(
                  ax + dx,
                  t.h + height + 1 - Math.floor(r / 3),
                  az + dz,
                  B.cycad_leaves,
                );
                if (r < 4) put(ax + dx, t.h + height, az + dz, B.cycad_leaves);
              }
            }
        } else if (
          ax >= 0 &&
          ax < 16 &&
          az >= 0 &&
          az < 16 &&
          n < 0.22 &&
          data[index(ax, t.h + 1, az)] === B.air
        ) {
          put(ax, t.h + 1, az, n < 0.1 ? B.giant_fern : B.horsetail);
          if (n < 0.075 && t.biome !== "volcanic_steppe")
            put(ax, t.h + 2, az, B.giant_fern);
        }
        if (n > 0.997 && t.h > SEA + 2)
          for (let dx = -2; dx <= 2; dx++)
            put(ax + dx, t.h + 1, az, B.fossil_stone);
      }
  } else {
    for (let z = 0; z < 16; z++)
      for (let x = 0; x < 16; x++) {
        const wx = cx * 16 + x,
          wz = cz * 16 + z,
          t = w.terrain(wx, wz),
          site = cityAt(w, wx, wz),
          n = hash(wx, 63, wz, s + 43034);
        if (site) {
          const dx = Math.abs(wx - site.x),
            dz = Math.abs(wz - site.z);
          if (dx < 4 || dz < 4) {
            put(x, t.h, z, B.city_asphalt);
            if ((dx === 0 || dz === 0) && (wx + wz) % 5 < 3)
              put(x, t.h, z, B.neon_cyan);
          }
        } else if (t.h > SEA + 2 && n > 0.985) put(x, t.h + 1, z, B.scrap_heap);
        if (
          t.biome === "reclaimed_gardens" &&
          n < 0.12 &&
          data[index(x, t.h + 1, z)] === B.air
        )
          put(x, t.h + 1, z, B.fern);
      }
    for (const site of citySites(w, cx * 16 + 8, cz * 16 + 8, 24))
      for (const b of cityBuildings(w, site)) {
        if (
          b.x + b.w < cx * 16 ||
          b.x > cx * 16 + 15 ||
          b.z + b.d + 10 < cz * 16 ||
          b.z > cz * 16 + 15
        )
          continue;
        for (let z = b.z; z < b.z + b.d; z++)
          for (let x = b.x; x < b.x + b.w; x++) {
            const edge =
                x === b.x ||
                x === b.x + b.w - 1 ||
                z === b.z ||
                z === b.z + b.d - 1,
              door = z === b.z + b.d - 1 && Math.abs(x - (b.x + 4.5)) < 1;
            const ground = w.terrain(x, z).h;
            for (let y = Math.max(ground, b.y - 10); y <= b.y + b.h; y++) {
              const level = y - b.y;
              let id =
                y <= b.y
                  ? B.chrome_bricks
                  : level === b.h
                    ? B.carbon_panel
                    : edge
                      ? level % 5 === 0
                        ? B.chrome_bricks
                        : level % 5 === 4
                          ? b.neon
                          : B.neon_glass
                      : level % 5 === 0
                        ? B.carbon_panel
                        : B.air;
              if (door && level > 0 && level < 4) id = B.air;
              // An ascending stair along the west interior connects every occupied floor.
              if (x === b.x + 1 || x === b.x + 2) {
                const step = z - b.z - 1;
                if (step >= 0 && step <= 5 && level > 0) {
                  const k = level % 5;
                  if (k === step % 5) id = B.chrome_bricks;
                  else if (k === (step + 1) % 5 || k === (step + 2) % 5)
                    id = B.air;
                }
              }
              global(x, y, z, id);
            }
          }
        // Street-side approach descends to the natural ground; high foundations
        // never leave the doorway above an unclimbable wall.
        for (let n = 0; n <= 10; n++)
          for (const dx of [4, 5]) {
            const x = b.x + dx,
              z = b.z + b.d + n,
              ground = w.terrain(x, z).h,
              y = b.y - n;
            if (y < ground) continue;
            for (let fill = ground; fill <= y; fill++)
              global(x, fill, z, B.chrome_bricks);
            global(x, y + 1, z, B.air);
            global(x, y + 2, z, B.air);
          }
        const chest = { x: b.x + 4, y: b.y + 1, z: b.z + 3 },
          pos = `${chest.x},${chest.y},${chest.z}`;
        if (
          Math.floor(chest.x / 16) === cx &&
          Math.floor(chest.z / 16) === cz
        ) {
          global(chest.x, chest.y, chest.z, B.chest);
          if (!w.containers[pos] && !w.edits.has(pos))
            w.containers[pos] = {
              type: "chest",
              slots: [
                {
                  id: "chrome_scrap",
                  count: 2 + Math.floor(hash(b.x, 77, b.z, s) * 4),
                },
                {
                  id: "circuit_board",
                  count: 1 + Math.floor(hash(b.x, 78, b.z, s) * 2),
                },
                ...Array(25).fill(null),
              ],
            };
        }
        global(b.x + 7, b.y + 1, b.z + 7, B.circuit_block);
      }
  }
  for (const [x, y, z, id] of w.editChunks.get(key) || [])
    put(x - cx * 16, y, z - cz * 16, id);
  w.dirty.add(key);
  return c;
}
