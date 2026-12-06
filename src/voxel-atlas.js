import { BLOCKS, ATLAS_COLS } from "./data.js";
import { EXTRA_ART } from "./block-art.js";
const rgb = (h) =>
  [1, 3, 5].map((i) => parseInt((h || "#889080").slice(i, i + 2), 16));
const jitter = (x, y, s) => {
  let n =
    Math.imul(x + 37, 374761393) ^
    Math.imul(y + 19, 668265263) ^
    Math.imul(s + 5, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
export function blockSurfaceFamily(key) {
  if (/^(water|lava)(_|$)/.test(key)) return "fluid";
  if (/ore/.test(key)) return "ore";
  if (/leaves|frond/.test(key)) return "leaves";
  if (/log|stem|hyphae/.test(key)) return "log";
  if (/planks|wood|bamboo_block/.test(key)) return "planks";
  if (/glass|pane/.test(key)) return "glass";
  if (/brick|cobble|runestone/.test(key)) return "masonry";
  if (/chrome|alloy|iron_block|copper_block|gold_block|machine/.test(key))
    return "metal";
  if (/wool|carpet/.test(key)) return "wool";
  if (/concrete|terracotta/.test(key)) return "ceramic";
  if (/sand|snow|ash|gravel/.test(key)) return "sediment";
  return "stone";
}
export function surfacePixel(key, face, x, y, color, seed = 0) {
  let base = rgb(color),
    shade = 0,
    alpha = 255;
  const family = blockSurfaceFamily(key),
    cluster = jitter(x >> 1, y >> 1, seed),
    grain = jitter(x, y, seed + 91);
  shade = cluster > 0.78 ? 8 : cluster < 0.23 ? -8 : 0;
  if (key === "grass" || key === "prehistoric_grass") {
    const edge = 3 + Math.floor(jitter(x >> 1, 0, 71) * 3);
    base =
      face === 0 || (face === 1 && y < edge)
        ? rgb(key === "grass" ? "#80b34b" : "#6d9f49")
        : rgb("#866044");
    shade =
      (cluster > 0.65 ? 7 : cluster < 0.2 ? -9 : 0) +
      (face === 1 && y === edge ? -12 : 0);
  } else if (/dirt|farmland|path$/.test(key)) {
    base = rgb(/path/.test(key) && face === 0 ? "#ab935c" : "#866044");
    shade = cluster > 0.8 ? 13 : cluster < 0.22 ? -14 : 0;
    if (/farmland/.test(key) && face === 0)
      shade = x % 4 === 0 ? -22 : x % 4 === 1 ? 8 : 0;
  } else if (family === "fluid") {
    base = rgb(/^lava/.test(key) ? "#ed792c" : "#427dd0");
    shade = (x + (y >> 2) * 3) % 9 < 3 ? -12 : cluster > 0.65 ? 7 : 0;
  } else if (family === "log") {
    if (face !== 1) {
      base = rgb(/birch/.test(key) ? "#d2b985" : "#ae8955");
      const ring = Math.floor(Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)));
      shade = ring % 3 === 0 ? -25 : ring % 3 === 1 ? 7 : 0;
    } else {
      shade =
        (jitter(x >> 1, y >> 3, seed) > 0.5 ? 9 : -9) + (x % 4 === 0 ? -17 : 0);
      if (/birch/.test(key)) {
        base = rgb("#dedbc6");
        if (y % 7 < 2 && jitter(x >> 2, y >> 2, seed) > 0.58) shade = -104;
      }
    }
  } else if (family === "planks") {
    const row = y >> 2;
    shade = y % 4 === 0 ? -24 : y % 4 === 1 ? 10 : 0;
    if ((x + row * 5) % 16 === 0) shade = -28;
    if (y % 4 === 3 && jitter(x >> 2, row, seed) > 0.75) shade = -10;
  } else if (family === "masonry") {
    const brick = /brick/.test(key),
      h = brick ? 4 : 5,
      row = Math.floor(y / h),
      xx = (x + row * (brick ? 4 : 3)) % 16;
    shade =
      y % h === 0 || xx % (brick ? 8 : 6) === 0
        ? -27
        : y % h === 1
          ? 9
          : (Math.floor(jitter(xx >> 2, row, seed) * 3) - 1) * 5;
    if (/moss/.test(key) && cluster > 0.65) base = rgb("#6e8951");
  } else if (family === "leaves") {
    const leaf = jitter(x >> 2, y >> 2, seed);
    shade = leaf > 0.66 ? 13 : leaf < 0.3 ? -17 : 0;
    if ((x % 4 === 0 && y % 4 < 2) || (x % 4 === 3 && y % 4 === 3)) shade = -24;
    if (grain > 0.88 && cluster < 0.5) alpha = 0;
  } else if (family === "ore") {
    const ore = base;
    base = rgb(/deepslate|cinder|hellfire/.test(key) ? "#53525b" : "#81817c");
    shade = cluster > 0.7 ? 8 : cluster < 0.2 ? -10 : 0;
    for (const [cx, cy] of [
      [3, 4],
      [11, 3],
      [7, 10],
      [13, 13],
    ])
      if (Math.abs(x - cx) + Math.abs(y - cy) < 3) {
        base = ore;
        shade = x <= cx && y <= cy ? 21 : x > cx && y > cy ? -23 : 0;
      }
  } else if (family === "glass") {
    alpha =
      x === 0 ||
      y === 0 ||
      x === 15 ||
      y === 15 ||
      (x - y === 3 && x < 8) ||
      (x - y === 6 && x < 11)
        ? 255
        : 0;
    shade = x === 0 || y === 0 ? 18 : -8;
  } else if (family === "metal") {
    shade = x === 0 || y === 15 ? -21 : y === 0 || x === 15 ? 10 : 0;
    if ((x === 2 || x === 13) && (y === 2 || y === 13)) shade = -27;
    if (/neon|machine/.test(key) && y === 7 && x > 3 && x < 12)
      base = rgb("#77dcd3");
  } else if (family === "wool")
    shade = (x % 2 === y % 2 ? 3 : -4) + (cluster > 0.8 ? 3 : 0);
  else if (family === "ceramic")
    shade = cluster > 0.92 ? 3 : cluster < 0.08 ? -3 : 0;
  else if (family === "sediment")
    shade = grain > 0.96 ? -9 : cluster > 0.6 ? 3 : 0;
  else {
    shade = (Math.floor(jitter(x >> 2, y >> 1, seed) * 4) - 2) * 5;
    if (y % 8 === 2 && x > 3 && x < 10) shade = -10;
  }
  return [...base.map((n) => Math.max(0, Math.min(255, n + shade))), alpha];
}
export function paintVoxelAtlas(canvas) {
  const ctx = canvas.getContext("2d"),
    seen = new Set();
  for (let id = 1; id < BLOCKS.length; id++) {
    const b = BLOCKS[id];
    if (
      b.relic ||
      b.timeMachine ||
      /^(time_machine|powered_time_machine|devin_relic|matthew_altar)/.test(
        b.key,
      )
    )
      continue;
    for (let face = 0; face < 3; face++) {
      const tile = (b.artTile ?? id * 3) + face;
      if (seen.has(tile)) continue;
      seen.add(tile);
      const ox = (tile % ATLAS_COLS) * 16,
        oy = Math.floor(tile / ATLAS_COLS) * 16;
      if (oy + 16 > canvas.height) continue;
      const old = ctx.getImageData(ox, oy, 16, 16),
        image = ctx.createImageData(16, 16);
      const preserve =
        /door|trapdoor|torch|crop|flower|poppy|cornflower|wild_grass|fern|cane|bamboo|ladder|rail|fire|portal|bed|table|furnace|chest|piston|relic|dispenser|observer|pumpkin|melon|bookshelf|sign|banner|machine|brewing|cake/.test(
          b.key,
        );
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 16; x++) {
          const i = (y * 16 + x) * 4,
            p = surfacePixel(b.key, face, x, y, b.color, id);
          if (preserve) {
            for (let c = 0; c < 3; c++)
              p[c] = Math.min(255, Math.round(old.data[i + c] / 12) * 12);
            p[3] = old.data[i + 3] < 128 ? 0 : 255;
          }
          image.data.set(p, i);
        }
      ctx.putImageData(image, ox, oy);
    }
  }
  const rect = (ox, oy, x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(ox + x, oy + y, w, h);
  };
  for (const [name, tile] of Object.entries(EXTRA_ART)) {
    const ox = (tile % ATLAS_COLS) * 16,
      oy = Math.floor(tile / ATLAS_COLS) * 16;
    rect(
      ox,
      oy,
      0,
      0,
      16,
      16,
      name === "furnace_front" ? "#82847e" : "#a77c46",
    );
    rect(ox, oy, 0, 0, 16, 1, "#c7a66b");
    rect(ox, oy, 0, 15, 16, 1, "#4e4335");
    if (name === "furnace_front") {
      rect(ox, oy, 3, 3, 10, 3, "#33383b");
      rect(ox, oy, 3, 9, 10, 5, "#303337");
      rect(ox, oy, 4, 10, 8, 1, "#5e625c");
    }
    if (name === "chest_front") {
      rect(ox, oy, 0, 4, 16, 1, "#493923");
      rect(ox, oy, 7, 3, 2, 4, "#d9c691");
    }
    if (name === "crafting_table_front") {
      rect(ox, oy, 2, 2, 12, 2, "#67482d");
      rect(ox, oy, 3, 5, 3, 8, "#5c442b");
      rect(ox, oy, 10, 5, 3, 8, "#d2ad70");
    }
  }
}
