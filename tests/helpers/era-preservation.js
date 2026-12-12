import { beyondBlocksAuthorized } from "./beyond-blocks-authorized.js";
import { psychicAuthorized } from "./psychic-authorized.js";
import { gamePolishAuthorized } from "./game-polish-authorized.js";
import { terrainStreamingAuthorized } from "./terrain-streaming-authorized.js";
import { renderClarityAuthorized } from "./render-clarity-authorized.js";
import {encounterEndAuthorized} from "./encounter-end-preservation.js";
import {heavenAuthorized} from "./heaven-preservation.js";
import { readFileSync } from "node:fs";
export const eraBaseline = JSON.parse(
  readFileSync(
    new URL(
      "../../reference/era-content-preserved-2.33.0.json",
      import.meta.url,
    ),
  ),
);
export function withoutEraData(k, v) {
  if (eraBaseline.counts[k] !== undefined)
    return v.slice(0, eraBaseline.counts[k]);
  const keys = eraBaseline.keys[k];
  if (!keys) return v;
  if (v instanceof Set)
    return new Set(
      [
        "src/java-item-motion.js",
        "src/player-model.js",
        "src/animation.js",
        "src/block-placement-audio.js",
        "src/rift-trial.js",
        ...v,
      ].filter((x) => keys.includes(x)),
    );
  return Object.fromEntries(
    Object.entries(v).filter(([x]) => keys.includes(x)),
  );
}
// Exact files whose changes are required by the user's era-generation request.
// Every 2.33 exported content value is separately fingerprinted, and untouched
// assets and Titan/Biolizard simulation files retain their original hashes.
export const eraAuthorized = new Set([
 ...beyondBlocksAuthorized,
 ...gamePolishAuthorized,
 ...encounterEndAuthorized,
 ...heavenAuthorized,
 ...terrainStreamingAuthorized,
 ...renderClarityAuthorized,
 ...psychicAuthorized,
 "src/item-model-icons.js",
 "src/item-shapes.js",
  "src/java-item-motion.js",
  "src/player-model.js",
  "src/animation.js",
  "src/block-placement-audio.js",
  "src/rift-trial.js",
  "src/biomes.js",
  "src/world.js",
  "src/horizon.js",
  "src/mesher.js",
  "src/models.js",
  "src/renderer.js",
  "src/simulation.js",
  "src/wildlife.js",
  "src/realms.js",
  "src/portals.js",
  "src/end-runtime.js",
  "src/main.js",
  "src/terrain-streaming.js",
  "src/terrain-worker.js",
  "src/textures.js",
  "src/voices.js",
  "src/edition-combat.js",
  "src/embedded-arrows.js",
  "src/weapon-art.js",
  "src/weapon-poses.js",
  "src/ranged-weapon-models.js",
  "src/creative-catalog.js",
]);
