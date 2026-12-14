import { onlineMultiplayerAuthorized } from "./online-multiplayer-authorized.js";
import { psychicAuthorized } from "./psychic-authorized.js";
import {eraAuthorized} from "./era-preservation.js";
// The current request authorizes sound design and encounter-menu entry points.
// 2.32.0 explicitly authorizes these Titan rendering changes; simulations remain guarded.
// 2.33.0 authorizes appended time-machine content/rewards and placement routing.
// time-content-preserved.test.js checks every earlier exported content entry.
export const soundEncounterAuthorized = new Set([
  ...onlineMultiplayerAuthorized,
  ...psychicAuthorized,
 ...eraAuthorized,
  "src/data.js", "src/creative-catalog.js", "src/block-shapes.js", "src/textures.js", "src/edition-interactions.js", "src/multiplayer-arena.js",
  "src/giganto-view.js", "src/wyvern-view.js", "src/titan-ao.js", "src/titan-shadow.js",
  "src/main.js",
  "src/terrain-streaming.js",
  "src/verity.css",
  "src/verity-visuals.js",
  "src/verity-music.js",
  "server/protocol.mjs",
  "scripts/build-verity-model.py",
  "public/models/verity/lord-verity.glb",
  "public/models/verity/model-info.json",
  "public/models/verity/NOTICE.txt",
  "src/audio.js",
  "src/verity.js",
  "src/touch.js",
  "src/verity-simulation.js",
  "src/multiplayer.js",
  "src/soundscape.js",
  "src/effects-audio.js",
  "src/foley.js",
  "src/ui.js",
  "src/style.css",
  "src/giganto.js",
  "src/wyvern-integration.js",
  "src/end-runtime.js",
  "src/rift-trial.js",
]);
