import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { DEFAULT_SETTINGS, VERSION } from "../src/data.js";
import { VIDEO_CHOICES } from "../src/graphics.js";
const baseline = JSON.parse(
  readFileSync(
    new URL("../reference/graphics-rollback-2.36.1.json", import.meta.url),
  ),
);
test("the complete runtime and supplied assets match the pre-voxel release except VERSION", () => {
  for (const [file, expected] of Object.entries(baseline.files)) {
    let bytes = readFileSync(new URL("../" + file, import.meta.url));
    if (file === "src/data.js")
      bytes = Buffer.from(
        bytes
          .toString()
          .replace(
            `export const VERSION = "${VERSION}";`,
            'export const VERSION = "2.35.0";',
          ),
      );
    assert.equal(
      createHash("sha256").update(bytes).digest("hex"),
      expected,
      file,
    );
  }
});
test("only the four original texture packs remain and all voxel conversion modules are removed", () => {
  assert.equal(DEFAULT_SETTINGS.texturePack, "renewed");
  assert.deepEqual(
    VIDEO_CHOICES.texturePack.map(([id]) => id),
    ["renewed", "soft", "classic", "supplied"],
  );
  for (const file of [
    "resource-packs.js",
    "voxel-atlas.js",
    "voxel-design.js",
    "voxel-geometry.js",
    "legacy-models.js",
    "legacy-skin-art.js",
    "legacy-textures.js",
    "legacy-weapon-art.js",
  ])
    assert.equal(
      existsSync(new URL("../src/" + file, import.meta.url)),
      false,
      file,
    );
});
