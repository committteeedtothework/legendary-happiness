import test from "node:test";
import assert from "node:assert/strict";
import { gunzipSync, gzipSync } from "node:zlib";
import { decodeWorldBackup, encodeWorldBackup } from "../src/world-backup.js";

const previousSave = () => ({
  format: 1,
  name: "Wörld",
  seed: "old",
  mode: "survival",
  player: { x: 3, y: 18, z: 4, xp: 27 },
  time: 10,
  inventory: { slots: [{ id: "stone", count: 2 }] },
  edits: { "3,21,4": 1 },
});

test("existing plain JSON saves still round-trip and malformed input fails before import", async () => {
  const save = previousSave();
  const { blob, extension } = await encodeWorldBackup(save);
  assert.equal(extension, ".json");
  assert.deepEqual(await decodeWorldBackup(blob), save);
  save.inventory.offhand = [{ id: "stone", count: 999 }];
  await assert.rejects(
    decodeWorldBackup(new Blob([JSON.stringify(save)])),
    /Invalid inventory/,
  );
  await assert.rejects(
    decodeWorldBackup(new Blob([gzipSync("{broken")])),
    SyntaxError,
  );
});

test("larger backups get a standard gzip wrapper and retain saves and archived realm data losslessly", async () => {
  const save = {
    ...previousSave(),
    realms: { overworld: { edits: { "-4,144,7": 1 } } },
    extra: "🌲".repeat(6 * 1024 * 1024),
  };
  const { blob, extension } = await encodeWorldBackup(save);
  assert.equal(extension, ".json.gz");
  assert.ok(blob.size < 100_000);
  assert.equal(
    JSON.parse(gunzipSync(new Uint8Array(await blob.arrayBuffer()))).extra,
    save.extra,
  );
  assert.deepEqual(await decodeWorldBackup(blob), save);
  await assert.rejects(
    decodeWorldBackup({ size: 129 * 1024 * 1024 }),
    /exceeds 128 MB/,
  );
});

test("a compact gzip stream cannot expand past the import ceiling", async () => {
  const compressed = gzipSync(Buffer.alloc(128 * 1024 * 1024 + 1, 32));
  await assert.rejects(
    decodeWorldBackup(new Blob([compressed])),
    /exceeds 128 MB/,
  );
});
