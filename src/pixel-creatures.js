import * as T from "three";
export const ERA_SKIN_PALETTES = Object.freeze({
  triceratops: ["#6f8956", "#bdc885"],
  stegosaurus: ["#668657", "#d69959"],
  brachiosaurus: ["#7f995b", "#d0c28b"],
  velociraptor: ["#a67a47", "#e0c397"],
  tyrannosaurus: ["#4e7046", "#adb87c"],
  pteranodon: ["#ad7958", "#d6b184"],
  mammoth: ["#70513b", "#b38b63"],
  saber_cat: ["#c89a55", "#eed4a0"],
});
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const color = (h, f) =>
  "#" +
  rgb(h)
    .map((n) =>
      Math.max(0, Math.min(255, Math.round(n * f)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
export function creaturePixels(type, base, region = "skin") {
  const g = Array.from({ length: 16 }, () => Array(16).fill("b")),
    robot = /drone|bot|citizen|sentinel|hound/.test(type),
    palette = {
      b: base,
      l: color(base, 1.15),
      d: color(base, 0.77),
      o: color(base, 0.55),
      a: color(base, 1.31),
    };
  const p = (x, y, c) => {
      if (g[y]?.[x] !== undefined) g[y][x] = c;
    },
    rect = (x, y, w, h, c) => {
      for (let j = y; j < y + h; j++)
        for (let i = x; i < x + w; i++) p(i, j, c);
    };
  if (region === "light") {
    rect(0, 0, 16, 16, "d");
    rect(1, 1, 14, 14, "b");
    rect(3, 3, 10, 10, "l");
    rect(4, 4, 3, 8, "a");
  } else if (robot) {
    rect(0, 0, 16, 1, "o");
    rect(0, 15, 16, 1, "o");
    rect(0, 0, 1, 16, "o");
    rect(15, 0, 1, 16, "o");
    rect(1, 1, 14, 1, "l");
    rect(1, 2, 1, 12, "l");
    rect(13, 2, 2, 12, "d");
    rect(3, 4, 9, 1, "d");
    rect(3, 11, 9, 1, "d");
    for (const [x, y] of [
      [2, 2],
      [12, 2],
      [2, 12],
      [12, 12],
    ]) {
      rect(x, y, 2, 2, "o");
      p(x, y, "l");
    }
    rect(5, 6, 6, 3, type === "chrome_sentinel" ? "d" : "l");
  } else if (type === "mammoth") {
    for (let x = 0; x < 16; x += 3)
      for (let y = x % 3; y < 16; y += 5) {
        rect(x, y, 1, 4, "d");
        p(x + 1, y + 1, "l");
      }
    rect(0, 13, 16, 3, "o");
    for (let x = 0; x < 16; x += 4) rect(x, 11, 2, 3, "d");
  } else if (type === "saber_cat") {
    for (const [x, y] of [
      [1, 2],
      [7, 0],
      [12, 4],
      [4, 8],
      [10, 11],
      [1, 13],
    ]) {
      rect(x, y, 2, 2, "d");
      p(x + 2, y + 1, "o");
    }
    rect(0, 14, 16, 2, "l");
  } else if (type === "pteranodon") {
    for (let i = 0; i < 16; i += 4) {
      rect(i, 0, 1, 16, "d");
      for (let y = 3; y < 16; y += 4) p(i + 2, y, "l");
    }
  } else {
    const seed = [...type].reduce((a, c) => a + c.charCodeAt(0), 0);
    rect(0, 0, 16, 2, "d");
    for (let x = 0; x < 16; x += 4) {
      rect(x, 2, 2, 2, "d");
      rect((x + 2) % 16, 6, 3, 2, "l");
      rect(x, 10, 2, 2, "d");
      p((x + seed) % 16, 13, "a");
    }
    if (["velociraptor", "tyrannosaurus"].includes(type))
      for (let y = 2; y < 13; y += 4) {
        rect((y + seed) % 12, y, 2, 3, "o");
      }
    rect(0, 15, 16, 1, "l");
  }
  return { width: 16, height: 16, grid: g, palette };
}
export function pixelCreatureMaterial(type, base, region = "skin") {
  const a = creaturePixels(type, base, region),
    canvas = document.createElement("canvas");
  canvas.width = canvas.height = 16;
  const c = canvas.getContext("2d");
  c.imageSmoothingEnabled = false;
  for (let y = 0; y < 16; y++)
    for (let x = 0; x < 16; x++) {
      c.fillStyle = a.palette[a.grid[y][x]];
      c.fillRect(x, y, 1, 1);
    }
  const map = new T.CanvasTexture(canvas);
  map.magFilter = map.minFilter = T.NearestFilter;
  map.generateMipmaps = false;
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  const m = new T.MeshLambertMaterial({
    map,
    ...(region === "light" ? { emissive: base, emissiveIntensity: 0.8 } : {}),
  });
  m.userData.pixelStyle = "minecraft-inspired-16";
  m.userData.paletteColor = base;
  m.userData.restEmissive = m.emissive.clone();
  return m;
}
const boxCache = new Map();
export function pixelCreatureBox(parent, w, h, d, x, y, z, mat) {
  const key = [w, h, d].join(",");
  let geometry = boxCache.get(key);
  if (!geometry) {
    geometry = new T.BoxGeometry(1, 1, 1);
    const uv = geometry.attributes.uv;
    for (let face = 0; face < 6; face++) {
      const width = face < 2 ? d : w,
        height = face < 4 && face > 1 ? d : h;
      for (let i = face * 4; i < face * 4 + 4; i++)
        uv.setXY(
          i,
          (uv.getX(i) * Math.max(1, Math.round(width * 8))) / 16,
          (uv.getY(i) * Math.max(1, Math.round(height * 8))) / 16,
        );
    }
    geometry.userData.shared = true;
    boxCache.set(key, geometry);
  }
  const mesh = new T.Mesh(geometry, mat);
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
