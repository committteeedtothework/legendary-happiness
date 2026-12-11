import { BLOCKS, ITEMS } from "./data.js";

const MIB = 1024 * 1024;
const COMPRESS_AT = 20 * MIB;
const MAX_BACKUP_BYTES = 128 * MIB;

// Small exports stay readable by older versions. Large exports use the same
// format-1 JSON inside a standard gzip stream when the browser supports it.
export async function encodeWorldBackup(data) {
  const json = new Blob([JSON.stringify(data)], { type: "application/json" });
  if (json.size <= COMPRESS_AT || typeof CompressionStream !== "function")
    return { blob: json, extension: ".json" };
  const stream = json.stream().pipeThrough(new CompressionStream("gzip"));
  const blob = await new Response(stream, {
    headers: { "Content-Type": "application/gzip" },
  }).blob();
  return { blob, extension: ".json.gz" };
}

async function readBackup(file) {
  const sizeError = () => new Error("The world backup exceeds 128 MB of JSON.");
  if (file.size > MAX_BACKUP_BYTES) throw sizeError();
  const header = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  if (header[0] !== 0x1f || header[1] !== 0x8b) return file.text();
  if (typeof DecompressionStream !== "function")
    throw new Error(
      "Extract the .json file from this gzip backup before importing.",
    );

  const reader = file
    .stream()
    .pipeThrough(new DecompressionStream("gzip"))
    .getReader();
  const decoder = new TextDecoder();
  const parts = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BACKUP_BYTES) throw sizeError();
      parts.push(decoder.decode(value, { stream: true }));
    }
    parts.push(decoder.decode());
    return parts.join("");
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export async function decodeWorldBackup(file) {
  const data = JSON.parse(await readBackup(file));
  if (
    data?.format !== 1 ||
    typeof data.seed !== "string" ||
    !data.player ||
    !data.inventory ||
    !data.edits ||
    typeof data.edits !== "object" ||
    Array.isArray(data.edits) ||
    !["survival", "creative"].includes(data.mode)
  )
    throw new Error("This is not a supported DCSMCRAFT backup.");

  const { inventory } = data;
  for (const part of ["slots", "craft", "equipment", "offhand"]) {
    if (inventory[part] != null && !Array.isArray(inventory[part]))
      throw new Error("Invalid inventory in backup.");
  }
  for (const stack of [
    ...(inventory.slots || []),
    ...(inventory.craft || []),
    ...(inventory.equipment || []),
    ...(inventory.offhand || []),
    inventory.cursor,
  ]) {
    if (
      stack != null &&
      (!Object.hasOwn(ITEMS, stack.id) ||
        !Number.isInteger(stack.count) ||
        stack.count < 1 ||
        stack.count > ITEMS[stack.id].stack)
    )
      throw new Error("Invalid inventory in backup.");
  }
  for (const [position, id] of Object.entries(data.edits)) {
    if (
      !/^-?\d+,-?\d+,-?\d+$/.test(position) ||
      !Number.isInteger(id) ||
      !BLOCKS[id]
    )
      throw new Error("Invalid terrain edits in backup.");
  }
  if (
    ![data.player.x, data.player.y, data.player.z, data.time].every(
      Number.isFinite,
    )
  )
    throw new Error("Invalid player data in backup.");
  return data;
}
