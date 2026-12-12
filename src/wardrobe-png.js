const MAX_IMPORTS = 6;
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

export function decodeWardrobe(raw, skins) {
  const entries = Array.isArray(raw?.imports)
    ? raw.imports.slice(0, MAX_IMPORTS)
    : [];
  const imports = [];
  for (const record of entries) {
    if (
      !record ||
      !/^custom-[a-f0-9]{8}$/.test(record.id || "") ||
      ![32, 64].includes(record.height) ||
      typeof record.data !== "string" ||
      record.data.length !== Math.ceil((64 * record.height * 4) / 3) * 4 ||
      imports.some((item) => item.id === record.id)
    )
      continue;
    try {
      const pixels = Uint8Array.from(atob(record.data), (c) => c.charCodeAt(0));
      if (pixels.length !== 64 * record.height * 4) continue;
      const name =
        typeof record.name === "string"
          ? record.name.slice(0, 32)
          : "Imported outfit";
      const clean = {
        id: record.id,
        name,
        data: record.data,
        height: record.height,
        slim: record.height === 64 && record.slim === true,
      };
      imports.push(clean);
      skins[record.id] = {
        name,
        style: record.id,
        collection: "Imported",
        skin: "#ba9379",
        shirt: "#626784",
        accent: "#d3caa7",
        slim: clean.slim,
        pixels,
        imageHeight: clean.height,
      };
    } catch {
      // Ignore a damaged appearance preference without losing the other outfits.
    }
  }
  const valid = (values) =>
    Array.isArray(values)
      ? [
          ...new Set(
            values.slice(0, 32).filter((id) => Object.hasOwn(skins, id)),
          ),
        ]
      : [];
  return {
    imports,
    favorites: valid(raw?.favorites),
    recent: valid(raw?.recent),
  };
}

export async function readSkinPNG(file, slim) {
  if (!file || file.size < 33 || file.size > 128 * 1024)
    throw Error("Choose a 64×64 or 64×32 PNG under 128 KB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const header = new DataView(bytes.buffer);
  const height = header.getUint32(20);
  if (
    !PNG_SIGNATURE.every((v, i) => v === bytes[i]) ||
    header.getUint32(8) !== 13 ||
    header.getUint32(12) !== 0x49484452 ||
    header.getUint32(16) !== 64 ||
    ![32, 64].includes(height)
  )
    throw Error("Skin PNG must be 64×64 or 64×32 pixels.");
  const bitmap = await createImageBitmap(
    new Blob([bytes], { type: "image/png" }),
  );
  try {
    if (bitmap.width !== 64 || bitmap.height !== height)
      throw Error("Skin dimensions changed while decoding.");
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.drawImage(bitmap, 0, 0);
    const pixels = context.getImageData(0, 0, 64, height).data;
    if (!pixels.some((value, index) => index % 4 === 3 && value >= 128))
      throw Error("The outfit is fully transparent.");
    let hash = slim ? 2166136262 : 2166136261;
    for (const value of pixels) hash = Math.imul(hash ^ value, 16777619);
    return {
      id: `custom-${(hash >>> 0).toString(16).padStart(8, "0")}`,
      name: file.name.replace(/\.png$/i, "").slice(0, 32) || "Imported outfit",
      data: btoa(String.fromCharCode(...pixels)),
      height,
      slim,
    };
  } finally {
    bitmap.close();
  }
}

export function importedSkinPixel(skin, part, face, x, y, side) {
  const modern = skin.imageHeight === 64;
  const arm = skin.slim ? 3 : 4;
  // The gameplay rig mounts the main hand on +X and the offhand on -X.
  const offhand = side < 0;
  const left = modern && offhand;
  const [u, v, w, d, ou, ov] = {
    head: [0, 0, 8, 8, 32, 0],
    body: [16, 16, 8, 4, 16, 32],
    arm: left ? [32, 48, arm, 4, 48, 48] : [40, 16, arm, 4, 40, 32],
    leg: left ? [16, 48, 4, 4, 0, 48] : [0, 16, 4, 4, 0, 32],
  }[part];
  if (!modern && offhand && ["arm", "leg"].includes(part)) {
    if (face === 0 || face === 1) face = 1 - face;
    x = (face < 2 ? d : w) - 1 - x;
  }
  const offsets = [
    [d + w, d],
    [0, d],
    [d, 0],
    [d + w, 0],
    [2 * d + w, d],
    [d, d],
  ];
  const [dx, dy] = offsets[face];
  const i = 4 * ((v + dy + y) * 64 + u + dx + x);
  const j = 4 * ((ov + dy + y) * 64 + ou + dx + x);
  const pixels = skin.pixels;
  const alpha = modern || part === "head" ? pixels[j + 3] / 255 : 0;
  const tint = [0, 1, 2].map((channel) =>
    Math.round(
      (pixels[i + 3] ? pixels[i + channel] : 32) * (1 - alpha) +
        (alpha ? pixels[j + channel] * alpha : 0),
    )
      .toString(16)
      .padStart(2, "0"),
  );
  return "#" + tint.join("");
}
