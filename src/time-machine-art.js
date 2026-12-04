import { BLOCKS, ATLAS_COLS } from "./data.js";
export function paintTimeAtlas(canvas) {
  const c = canvas.getContext("2d");
  for (const b of BLOCKS.filter((b) => b.timeMachine))
    for (let face = 0; face < 3; face++) {
      const tile = b.artTile + face,
        x = (tile % ATLAS_COLS) * 16,
        y = Math.floor(tile / ATLAS_COLS) * 16;
      const fill = (color, a, z, w, h) => {
        c.fillStyle = color;
        c.fillRect(x + a, y + z, w, h);
      };
      fill("#26384b", 0, 0, 16, 16);
      fill("#b1bfca", 0, 0, 16, 2);
      fill("#6b7e91", 0, 14, 16, 2);
      fill("#6c8499", 0, 2, 2, 12);
      fill("#6c8499", 14, 2, 2, 12);
      fill("#121e30", 3, 3, 10, 10);
      const glow = b.powered ? "#77efe0" : "#6b7582";
      fill(glow, 5, 4, 6, 2);
      fill(glow, 6, 6, 4, 4);
      fill(glow, 5, 10, 6, 2);
      fill("#e3be65", 3, 3, 2, 2);
      fill("#e3be65", 11, 11, 2, 2);
      fill("#ded8bd", 7, 6, 2, 1);
      fill("#c18d48", 3, 13, 2, 1);
    }
}
export function paintTimeItem(c, id) {
  if (!["time_stone", "time_machine", "powered_time_machine"].includes(id))
    return false;
  c.save();
  if (id === "time_stone") {
    c.shadowColor = "#74e5de";
    c.shadowBlur = 4;
    c.fillStyle = "#276e89";
    c.beginPath();
    c.moveTo(16, 2);
    c.lineTo(26, 11);
    c.lineTo(23, 25);
    c.lineTo(13, 31);
    c.lineTo(5, 20);
    c.lineTo(8, 8);
    c.closePath();
    c.fill();
    c.shadowBlur = 0;
    c.fillStyle = "#8ef5e3";
    c.beginPath();
    c.moveTo(16, 4);
    c.lineTo(23, 12);
    c.lineTo(14, 26);
    c.lineTo(9, 17);
    c.closePath();
    c.fill();
    c.fillStyle = "#e3fff1";
    c.fillRect(13, 8, 3, 7);
    c.fillStyle = "#d8ac54";
    c.fillRect(11, 27, 10, 2);
  } else {
    const powered = id === "powered_time_machine";
    c.fillStyle = "#1b2d40";
    c.fillRect(5, 5, 22, 24);
    c.fillStyle = "#b6c9d0";
    c.fillRect(4, 3, 24, 4);
    c.fillRect(4, 27, 24, 4);
    c.fillRect(5, 7, 3, 20);
    c.fillRect(24, 7, 3, 20);
    c.fillStyle = "#d5ac54";
    c.fillRect(9, 10, 14, 2);
    c.fillRect(9, 22, 14, 2);
    c.fillStyle = powered ? "#6ee4d4" : "#84909d";
    c.fillRect(12, 12, 8, 3);
    c.fillRect(14, 15, 4, 4);
    c.fillRect(12, 19, 8, 3);
    c.fillStyle = "#e5f5ef";
    c.fillRect(16, 12, 2, 3);
    c.fillStyle = powered ? "#a5ffb9" : "#c5835d";
    c.fillRect(20, 26, 2, 1);
  }
  c.restore();
  return true;
}
