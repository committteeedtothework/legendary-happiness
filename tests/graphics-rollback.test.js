import { onlineMultiplayerAuthorized } from "./helpers/online-multiplayer-authorized.js";
import { beyondBlocksAuthorized } from "./helpers/beyond-blocks-authorized.js";
import { psychicAuthorized } from "./helpers/psychic-authorized.js";
import { gamePolishAuthorized } from "./helpers/game-polish-authorized.js";
import { terrainStreamingAuthorized } from "./helpers/terrain-streaming-authorized.js";
import { renderClarityAuthorized } from "./helpers/render-clarity-authorized.js";
import {encounterEndAuthorized} from "./helpers/encounter-end-preservation.js";
import { heavenAuthorized } from "./helpers/heaven-preservation.js";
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
test("the pre-voxel art, supplied assets and arenas remain unchanged outside authorized Heaven and encounter-lifecycle hooks", () => {
  for (const [file, expected] of Object.entries(baseline.files)) {
    if (onlineMultiplayerAuthorized.has(file) || beyondBlocksAuthorized.has(file) || heavenAuthorized.has(file) || encounterEndAuthorized.has(file) || gamePolishAuthorized.has(file) || terrainStreamingAuthorized.has(file) || renderClarityAuthorized.has(file) || psychicAuthorized.has(file)) continue;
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
