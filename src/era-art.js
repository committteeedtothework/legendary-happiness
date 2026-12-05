import { BLOCKS, ITEMS, ATLAS_COLS } from "./data.js";
export function paintEraAtlas(canvas) {
  const c = canvas.getContext("2d");
  for (const b of BLOCKS.filter((b) => b.eraContent))
    for (let f = 0; f < 3; f++) {
      const tile = b.artTile + f,
        ox = (tile % ATLAS_COLS) * 16,
        oy = Math.floor(tile / ATLAS_COLS) * 16;
      const p = (color, x, y, w = 1, h = 1) => {
        c.fillStyle = color;
        c.fillRect(ox + x, oy + y, w, h);
      };
      c.clearRect(ox, oy, 16, 16);
      p(b.color, 0, 0, 16, 16);
      if (b.plant) {
        c.clearRect(ox, oy, 16, 16);
        p("#477d39", 7, 1, 2, 15);
        for (let y = 3; y < 15; y += 3) {
          const n = Math.min(6, Math.floor(y / 2));
          p(b.color, 8 - n, y, n * 2, 2);
        }
        continue;
      }
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 16; x++)
          if ((x * 37 + y * 59 + tile * 13) % 23 < 3) p("#00000013", x, y);
      if (b.key.includes("turf")) {
        p("#3f6340", 0, 6, 16, 10);
        for (let x = 0; x < 16; x += 3) p(b.color, x, 4, 2, 4);
        if (f === 0) {
          p(b.color, 0, 0, 16, 16);
          for (let x = 1; x < 16; x += 4) p("#9cba64", x, (x * 5) % 14, 2, 2);
        }
      } else if (b.key === "cycad_log") {
        for (let y = 0; y < 16; y += 4) {
          p("#453a29", 0, y, 16, 1);
          for (let x = 0; x < 16; x += 4)
            p("#a08b5c", x + (y % 3), y + 1, 2, 2);
        }
      } else if (b.key === "cycad_leaves") {
        for (let i = 0; i < 8; i++) {
          p("#85ae56", i * 2, 0, 1, 16);
          p("#234d30", 0, i * 2, 16, 1);
        }
      } else if (b.key === "fossil_stone") {
        for (let i = 2; i < 14; i++) {
          p("#e2d9ad", i, 8, 1, 2);
          if (i % 3 === 0) {
            p("#d4cba4", i, 4, 1, 4);
            p("#d4cba4", i, 10, 1, 3);
          }
        }
      } else if (b.key === "amber_ore" || b.key === "chrome_ore") {
        p("#677079", 0, 0, 16, 16);
        for (const [x, y] of [
          [2, 3],
          [8, 2],
          [5, 9],
          [11, 11],
        ]) {
          p(b.color, x, y, 3, 3);
          p("#def5df", x, y, 1, 1);
        }
      } else if (b.key === "chrome_block" || b.key === "chrome_bricks") {
        p("#5c7b91", 0, 0, 16, 1);
        p("#deedf1", 0, 1, 16, 1);
        p("#526d80", 0, 15, 16, 1);
        for (let y = 4; y < 16; y += 5) p("#89a7bd", 0, y, 16, 1);
        if (b.key === "chrome_bricks") {
          for (let y = 0; y < 16; y += 5) p("#527489", y % 2 ? 4 : 10, y, 1, 5);
        } else {
          p("#effaff", 2, 3, 2, 9);
          p("#8eaec7", 12, 3, 2, 10);
        }
      } else if (b.key === "carbon_panel") {
        p("#101d2a", 0, 0, 16, 16);
        for (let n = 0; n < 16; n += 4) {
          p("#344b5c", n, 0, 1, 16);
          p("#344b5c", 0, n, 16, 1);
        }
      } else if (/neon_cyan|neon_magenta/.test(b.key)) {
        p("#1d2a3b", 0, 0, 16, 16);
        p(b.color, 0, 5, 16, 6);
        p("#e4ffff", 0, 7, 16, 2);
      } else if (b.key === "neon_glass") {
        c.clearRect(ox, oy, 16, 16);
        p("#71dce283", 0, 0, 16, 16);
        p("#d6ffff", 0, 0, 16, 1);
        p("#71dce2", 0, 0, 1, 16);
        p("#d6ffff77", 4, 4, 1, 6);
      } else if (b.key === "circuit_block" || b.key === "circuit_soil") {
        for (let i = 2; i < 15; i += 4) {
          p("#70b3a7", i, 0, 1, 10);
          p("#70b3a7", i, 9, 4, 1);
          p("#d6c47b", i - 1, 3, 3, 2);
        }
        if (b.key === "circuit_block") p("#213c43", 5, 5, 6, 6);
      } else if (b.key === "scrap_heap") {
        for (let i = 0; i < 12; i++)
          p(i % 2 ? "#b9c8c7" : "#384957", (i * 7) % 14, (i * 11) % 14, 3, 2);
      } else if (b.key === "amber_block") {
        p("#e7ad42", 0, 0, 16, 16);
        p("#ffe3a0", 2, 2, 2, 11);
        p("#8e5c22", 6, 7, 5, 1);
        p("#8e5c22", 8, 5, 1, 6);
      } else if (b.key === "cycad_planks") {
        for (let y = 3; y < 16; y += 4) p("#795a3d", 0, y, 16, 1);
      }
    }
}
export function paintEraItem(c, id) {
  const it = ITEMS[id];
  if (!it) return false;
  if (
    ![
      "amber_shard",
      "ancient_fossil",
      "raw_chrome",
      "chrome_ingot",
      "chrome_scrap",
      "circuit_board",
      "power_cell",
      "chrome_arrow",
    ].includes(id)
  )
    return false;
  const p = (color, x, y, w, h) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  if (id === "chrome_ingot") {
    p("#39536b", 3, 13, 25, 12);
    p("#9cc9da", 5, 10, 21, 13);
    p("#e5faff", 7, 8, 17, 8);
    p("#638ba8", 5, 22, 21, 3);
  } else if (id === "circuit_board") {
    p("#1a3d3e", 5, 4, 22, 24);
    p("#3d9e8b", 7, 6, 18, 20);
    for (let i = 10; i < 25; i += 5) {
      p("#b9d881", i, 6, 1, 20);
      p("#d0b770", 7, i, 18, 1);
    }
    p("#243f51", 12, 11, 9, 9);
  } else if (id === "power_cell") {
    p("#2b4158", 9, 4, 14, 25);
    p("#6ee8e9", 11, 8, 10, 16);
    p("#d5f9f5", 12, 10, 3, 11);
    p("#bed7de", 12, 2, 8, 4);
    p("#bed7de", 10, 26, 12, 3);
  } else if (id === "chrome_arrow") {
    p("#7db6cc", 14, 6, 3, 22);
    p("#ccf2f7", 11, 2, 9, 6);
    p("#68e4e1", 13, 1, 5, 4);
    p("#778fba", 9, 23, 5, 5);
    p("#b5e9e6", 17, 23, 5, 5);
  } else if (id === "ancient_fossil") {
    p("#796d50", 5, 13, 22, 5);
    for (let x = 7; x < 27; x += 5) {
      p("#d2c49c", x, 7, 3, 17);
      p("#e7dfb8", x - 1, 6, 5, 3);
    }
    p("#e7dfb8", 3, 12, 25, 3);
  } else if (id === "amber_shard") {
    c.fillStyle = "#db9233";
    c.beginPath();
    c.moveTo(16, 2);
    c.lineTo(27, 11);
    c.lineTo(21, 28);
    c.lineTo(9, 25);
    c.lineTo(5, 9);
    c.closePath();
    c.fill();
    p("#ffe3a0", 11, 6, 4, 13);
    p("#906122", 17, 15, 6, 2);
  } else {
    p("#38536a", 5, 11, 22, 15);
    p("#a7c8d7", 8, 7, 17, 15);
    p("#dceef0", 10, 7, 3, 9);
    if (id === "chrome_scrap") {
      p("#263f53", 13, 13, 10, 4);
      p("#7894a4", 20, 20, 7, 6);
    }
  }
  return true;
}
