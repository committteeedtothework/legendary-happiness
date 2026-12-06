// Original 16x16 source art, matching the existing refined inventory sprites.
export const ERA_PIXEL_ITEMS = [
  "amber_shard",
  "ancient_fossil",
  "raw_chrome",
  "chrome_ingot",
  "chrome_scrap",
  "circuit_board",
  "power_cell",
  "chrome_arrow",
  "time_stone",
];
export function eraItemPixels(id) {
  if (!ERA_PIXEL_ITEMS.includes(id)) return null;
  const grid = Array.from({ length: 16 }, () => Array(16).fill(".")),
    palette = {
      o: "#293844",
      d: "#526b80",
      b: "#8eb4c8",
      l: "#d7f0ef",
      w: "#f2f7d8",
      c: "#5ac9cf",
      g: "#3d7b63",
      G: "#80ac72",
      a: "#c7933b",
      A: "#eac16c",
      r: "#80633b",
    };
  const p = (x, y, c) => {
      if (grid[y]?.[x] !== undefined) grid[y][x] = c;
    },
    rect = (x, y, w, h, c) => {
      for (let j = y; j < y + h; j++)
        for (let i = x; i < x + w; i++) p(i, j, c);
    },
    line = (x, y, X, Y, c) => {
      const n = Math.max(Math.abs(X - x), Math.abs(Y - y));
      for (let i = 0; i <= n; i++)
        p(
          Math.round(x + ((X - x) * i) / (n || 1)),
          Math.round(y + ((Y - y) * i) / (n || 1)),
          c,
        );
    };
  if (id === "chrome_ingot") {
    rect(2, 7, 12, 5, "o");
    rect(3, 6, 10, 5, "b");
    rect(5, 4, 7, 2, "l");
    line(3, 6, 5, 4, "l");
    rect(4, 7, 8, 2, "l");
    rect(3, 10, 10, 2, "d");
    rect(4, 7, 1, 3, "w");
  } else if (id === "raw_chrome") {
    for (const [x, y, w, h] of [
      [3, 5, 5, 6],
      [8, 3, 4, 7],
      [6, 9, 7, 4],
    ]) {
      rect(x - 1, y, w + 1, h + 1, "o");
      rect(x, y, w, h, "d");
      rect(x + 1, y, w - 1, 2, "b");
      p(x + 1, y, "l");
    }
    rect(4, 7, 2, 2, "c");
    rect(9, 10, 2, 2, "l");
  } else if (id === "chrome_scrap") {
    line(2, 10, 8, 4, "o");
    line(3, 11, 9, 5, "b");
    line(4, 11, 10, 5, "l");
    rect(7, 9, 6, 4, "o");
    rect(8, 9, 4, 3, "d");
    rect(8, 9, 4, 1, "l");
    rect(5, 3, 3, 2, "b");
  } else if (id === "circuit_board") {
    rect(2, 2, 12, 12, "o");
    rect(3, 3, 10, 10, "g");
    rect(5, 5, 6, 6, "o");
    rect(6, 6, 4, 4, "d");
    for (const x of [4, 7, 11]) {
      rect(x, 3, 1, 2, "A");
      rect(x, 11, 1, 2, "A");
    }
    for (const y of [4, 7, 11]) {
      rect(3, y, 2, 1, "G");
      rect(11, y, 2, 1, "G");
    }
    rect(7, 7, 2, 2, "c");
    p(6, 6, "l");
  } else if (id === "power_cell") {
    rect(5, 1, 6, 2, "o");
    rect(4, 3, 8, 11, "o");
    rect(5, 3, 6, 10, "d");
    rect(6, 4, 4, 8, "c");
    rect(6, 4, 1, 7, "l");
    rect(5, 12, 6, 1, "b");
    rect(6, 1, 4, 1, "l");
    rect(6, 14, 4, 1, "o");
  } else if (id === "chrome_arrow") {
    line(3, 12, 12, 3, "o");
    line(4, 12, 12, 4, "b");
    rect(10, 2, 4, 3, "l");
    rect(12, 2, 2, 4, "b");
    p(13, 2, "w");
    line(3, 9, 3, 13, "d");
    line(2, 12, 6, 12, "l");
    p(4, 11, "c");
  } else if (id === "ancient_fossil") {
    line(3, 12, 12, 3, "r");
    line(4, 12, 12, 4, "A");
    for (const [x, y] of [
      [3, 10],
      [6, 7],
      [9, 4],
    ]) {
      rect(x - 1, y - 2, 2, 6, "r");
      rect(x, y - 2, 2, 6, "w");
      rect(x - 1, y - 2, 2, 1, "l");
    }
    line(4, 11, 12, 3, "w");
  } else if (id === "amber_shard") {
    for (let y = 2; y < 14; y++) {
      const a = y < 7 ? Math.max(2, 7 - y) : 3,
        b = y < 7 ? 10 + Math.floor(y / 3) : 13 - Math.floor((y - 7) / 2);
      for (let x = a; x <= b; x++)
        p(x, y, x === a || x === b ? "r" : x < a + 3 ? "A" : "a");
    }
    rect(5, 4, 2, 6, "w");
    rect(8, 8, 3, 1, "r");
    rect(9, 7, 1, 4, "r");
    p(7, 12, "A");
  } else {
    const rows = [
      "      oooo      ",
      "    oooccboo    ",
      "   oclllllbco   ",
      "  ocllcccllbco  ",
      "  oclccbbclbco  ",
      " oclcbddbcclbco ",
      " oclcbddbcclbco ",
      " oclbccbccclbco ",
      "  oclccccc lbco ".replace(" ", " "),
      "  occllllbcco   ",
      "   occbbccco    ",
      "    ooccoo      ",
      "      oo        ",
    ];
    rows.forEach((r, y) =>
      [...r].forEach((c, x) => {
        if (palette[c]) p(x, y + 1, c);
      }),
    );
  }
  return { width: 16, height: 16, grid, palette };
}
export function paintEraPixelItem(ctx, id) {
  const a = eraItemPixels(id);
  if (!a) return false;
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      const c = a.palette[a.grid[y][x]];
      if (c) {
        ctx.fillStyle = c;
        ctx.fillRect(x * 2, y * 2, 2, 2);
      }
    }
  return true;
}
