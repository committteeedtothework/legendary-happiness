import * as old from "./legacy-weapon-art.js";
import { voxelGraphics, isProtectedWeapon } from "./resource-packs.js";
export const { WEAPON_FAMILIES, isWeapon, WEAPON_IDS } = old;
export function weaponPalette(id) {
  const p = old.weaponPalette(id);
  if (!voxelGraphics() || isProtectedWeapon(id)) return p;
  return {
    ...p,
    h: "#60422b",
    H: "#a27a47",
    o: id === "devin_sword" ? "#164858" : "#29302e",
    ...(id.startsWith("hellfire_")
      ? {
          b: "#c64f32",
          l: "#ffb558",
          d: "#773035",
          o: "#352732",
          h: "#534030",
          H: "#ac8150",
        }
      : {}),
    ...(id.startsWith("dirt_")
      ? { b: "#97714a", l: "#c0a06c", d: "#604c37", o: "#37372a" }
      : {}),
  };
}
function art(width, height, anchor, unit) {
  const grid = Array.from({ length: height }, () => Array(width).fill("."));
  const put = (x, y, c) => {
    if (grid[y]?.[x] !== undefined) grid[y][x] = c;
  };
  const rect = (x, y, w, h, c) => {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) put(i, j, c);
  };
  const line = (x, y, X, Y, c) => {
    const n = Math.max(Math.abs(X - x), Math.abs(Y - y));
    for (let i = 0; i <= n; i++)
      put(
        Math.round(x + ((X - x) * i) / (n || 1)),
        Math.round(y + ((Y - y) * i) / (n || 1)),
        c,
      );
  };
  return { grid, width, height, anchor, unit, put, rect, line };
}
function outline(p) {
  const copy = p.grid.map((r) => r.slice());
  for (let y = 0; y < p.height; y++)
    for (let x = 0; x < p.width; x++)
      if (
        copy[y][x] === "." &&
        [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].some(([a, b]) => copy[y + b]?.[x + a] && copy[y + b][x + a] !== ".")
      )
        p.grid[y][x] = "o";
  return p;
}
export function weaponPixels(id, stage = 0) {
  const original = old.weaponPixels(id, stage);
  if (!original || !voxelGraphics() || isProtectedWeapon(id)) return original;
  const kind = original.kind;
  if (["bow", "crossbow", "shield"].includes(kind))
    return { ...original, palette: weaponPalette(id), visualPack: "voxel" };
  const legendary = id === "devin_sword",
    long = ["spear", "trident"].includes(kind),
    p = art(
      legendary ? 24 : 16,
      long || legendary ? 32 : 16,
      long ? [7.5, 25.5] : legendary ? [11.5, 25.5] : [4.5, 12.5],
      long ? 0.0375 : legendary ? 0.03125 : 1 / 16,
    ),
    R = p.rect,
    L = p.line,
    P = p.put;
  if (legendary) {
    R(10, 23, 3, 7, "h");
    R(10, 29, 3, 1, "G");
    for (let y = 24; y < 29; y += 2) R(10, y, 3, 1, "H");
    R(4, 21, 15, 2, "g");
    R(3, 20, 3, 2, "G");
    R(18, 20, 3, 2, "G");
    R(9, 20, 5, 4, "g");
    R(10, 21, 3, 2, "r");
    for (let y = 3; y < 21; y++) {
      const w = y < 7 ? Math.max(1, y - 2) : y < 10 ? 5 : 7,
        x = 12 - Math.floor(w / 2);
      R(x, y, w, 1, "b");
      P(x, y, "l");
      P(x + w - 1, y, "d");
      if (y % 3 === 0) R(x + 1, y, Math.max(1, w - 2), 1, "l");
    }
    R(11, 10, 2, 9, "r");
    P(12, 2, "l");
  } else if (kind === "spear" || kind === "trident") {
    R(7, 9, 2, 21, "h");
    R(7, 12, 1, 16, "H");
    for (let y = 13; y < 27; y += 4) R(7, y, 2, 1, "g");
    if (kind === "spear") {
      for (let y = 2; y < 11; y++) {
        const w = y < 6 ? y - 1 : 10 - y;
        R(8 - Math.floor(w / 2), y, Math.max(1, w), 1, "b");
        P(8 - Math.floor(w / 2), y, "l");
      }
    } else {
      R(3, 3, 2, 7, "b");
      R(11, 3, 2, 7, "b");
      R(7, 1, 2, 10, "b");
      R(4, 9, 8, 2, "b");
      R(3, 3, 1, 5, "l");
      R(7, 1, 1, 9, "l");
      R(11, 3, 1, 5, "l");
    }
  } else if (kind === "sword") {
    L(3, 13, 7, 9, "h");
    L(4, 13, 8, 9, "H");
    L(3, 9, 7, 13, "g");
    L(7, 8, 12, 3, "b");
    L(8, 9, 13, 4, "b");
    L(7, 8, 12, 3, "l");
    P(13, 3, "l");
    P(12, 4, "r");
  } else if (kind === "pickaxe") {
    L(3, 13, 10, 6, "h");
    L(4, 13, 10, 7, "H");
    R(3, 3, 9, 2, "b");
    R(9, 4, 3, 3, "b");
    R(11, 6, 2, 4, "b");
    R(4, 3, 6, 1, "l");
    P(11, 5, "l");
  } else if (kind === "axe") {
    L(3, 13, 10, 6, "h");
    L(4, 13, 10, 7, "H");
    R(5, 2, 6, 2, "b");
    R(3, 4, 8, 3, "b");
    R(3, 7, 4, 2, "b");
    R(4, 4, 2, 3, "l");
    R(6, 2, 4, 1, "l");
  } else if (kind === "shovel") {
    L(3, 13, 10, 6, "h");
    L(4, 13, 10, 7, "H");
    R(9, 2, 4, 3, "b");
    R(8, 4, 4, 3, "b");
    R(9, 2, 3, 1, "l");
    R(8, 4, 1, 2, "l");
  } else if (kind === "hoe") {
    L(3, 13, 10, 6, "h");
    L(4, 13, 10, 7, "H");
    R(4, 3, 7, 2, "b");
    R(4, 4, 2, 3, "b");
    R(5, 3, 5, 1, "l");
  } else if (kind === "mace") {
    L(3, 13, 9, 7, "h");
    L(4, 13, 9, 8, "H");
    R(7, 2, 6, 6, "b");
    R(6, 3, 8, 4, "d");
    R(7, 3, 5, 4, "b");
    R(7, 2, 5, 1, "l");
    R(8, 4, 2, 2, "l");
  } else
    return { ...original, palette: weaponPalette(id), visualPack: "voxel" };
  outline(p);
  return {
    ...p,
    id,
    kind,
    depth: legendary ? 0.04 : 1 / 16,
    palette: weaponPalette(id),
    legendary,
    visualPack: "voxel",
  };
}
export const pistolPixels = old.pistolPixels;
export function paintWeaponIcon(ctx, id) {
  if (!voxelGraphics() || isProtectedWeapon(id))
    return old.paintWeaponIcon(ctx, id);
  if (!isWeapon(id)) return false;
  ctx.imageSmoothingEnabled = false;
  const paint = (p, x, y, s) => {
    for (let j = 0; j < p.height; j++)
      for (let i = 0; i < p.width; i++) {
        const color = p.palette[p.grid[j][i]];
        if (color) {
          ctx.fillStyle = color;
          ctx.fillRect(x + i * s, y + j * s, s, s);
        }
      }
  };
  if (id === "matthew_dual_pistols") {
    paint(pistolPixels(), 0, 0, 1);
    paint(pistolPixels(true), 8, 16, 1);
  } else {
    const p = weaponPixels(id),
      s = Math.max(1, Math.floor(32 / Math.max(p.width, p.height)));
    paint(
      p,
      Math.floor((32 - p.width * s) / 2),
      Math.floor((32 - p.height * s) / 2),
      s,
    );
  }
  return true;
}
