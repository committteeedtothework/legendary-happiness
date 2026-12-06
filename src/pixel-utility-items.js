import { ITEMS } from "./data.js";
export function paintPixelUtilityItem(c, id) {
  if (!/(?:^|_)chain$/.test(id) || !ITEMS[id]) return false;
  const oxidized = id.includes("oxidized"),
    weathered = id.includes("weathered"),
    exposed = id.includes("exposed"),
    iron = id.includes("iron"),
    palette = iron
      ? ["#39474f", "#9cadb0", "#e1e9dc"]
      : oxidized
        ? ["#2b5c51", "#5ea58b", "#9bc8a7"]
        : weathered
          ? ["#395f55", "#75997a", "#b9c89c"]
          : exposed
            ? ["#684e3e", "#a97851", "#d9ac79"]
            : ["#693e2f", "#bd7952", "#e4b07b"];
  const g = Array.from({ length: 16 }, () => Array(16).fill("."));
  const p = (x, y, s) => {
    if (g[y]?.[x] !== undefined) g[y][x] = s;
  };
  for (let n = 0; n < 3; n++) {
    const x = 4 + n * 2,
      y = 10 - n * 4;
    for (let yy = 0; yy < 5; yy++)
      for (let xx = 0; xx < 5; xx++)
        if (xx === 0 || xx === 4 || yy === 0 || yy === 4)
          p(x + xx, y + yy, xx === 0 || yy === 0 ? "l" : "d");
    for (let yy = 1; yy < 4; yy++) {
      p(x + 1, y + yy, "b");
      p(x + 3, y + yy, "b");
    }
  }
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const n = { d: 0, b: 1, l: 2 }[g[y][x]];
      if (n !== undefined) {
        c.fillStyle = palette[n];
        c.fillRect(x * 2, y * 2, 2, 2);
      }
    }
  return true;
}
