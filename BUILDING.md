# 2.37.1 encounter controls

Run npm test, build the unpacked desktop app, then run node tests/desktop/encounter-end.mjs in isolation. Build the standalone/Windows HTML and portable editions as usual. The native check exercises real menu cancellation, saved arena returns, controller confirmation, loot preservation and reload. Do not change main or deploy mobile.

# 2.37.0 Heaven builds

Run npm test, build the unpacked Electron app, then run node tests/desktop/heaven.mjs in isolation before portable compression. Build standalone HTML and the Windows HTML edition with the existing commands. HEAVEN.md describes the source and native checks. Preserve main and the deployed mobile release.

# 2.36.1 rollback builds

Runtime source is restored byte-for-byte to 2.35.0 except the displayed version. Run npm test and the existing builds; tests/desktop/graphics-rollback.mjs checks an actual 2.36.0 world with the packaged 2.36.1 runtime, removed settings, valid texture-pack choices and reload persistence. Keep main and deployed mobile unchanged.

# Pixel style and version launcher — 2.35.0

Use Node 24.22.1/npm 11.9.0. Run the full unit suite, pixel registry browser audit, the launcher unit tests and native integration checks documented in LAUNCHER.md. Build the game runtimes/standalone/legacy launcher, then the separate version launcher. Both Windows and Linux application payloads must match. Run GPU/native save checks before portable compression.

Future artwork follows PIXEL-STYLE.md. Do not add smooth/filtered item art or untextured shiny era mobs. Preserve numeric content/recipe/Creative indices and supplied originals. New game releases are discovered from the official GitHub release feed; retain the known historical checksums when regenerating launcher/catalog.json. Main and hosted mobile are not part of this release.

## Earlier build notes

# Prehistoric and cyberpunk eras — 2.34.0

Use Node 24.22.1/npm 11.9.0. Run `npm test` and `npx playwright test --config playwright.eras.config.js --workers=1`. Normal prebuild hooks regenerate the embedded terrain worker. Era models, textures and voices are original local code; no asset service is required. Run the existing Electron, standalone and Windows HTML builds below. Then run `node tests/desktop/eras.mjs` and the existing offline Biolizard checkpoint check sequentially, before portable compression.

The era content baseline is the published 2.33.0 source. Generation version 16 and all old numeric content indices remain intact. New terrain varies by saved era, including in workers and distant previews. Do not deploy mobile or merge main as part of this release.

## Earlier build notes

# Time Machine and placement audio — 2.33.0

No new dependencies or external media are required. Use Node 24.22.1/npm 11.9.0. Run `npm test` and `npx playwright test --config playwright.time-machine.config.js`. The browser suite covers actual crafting/activation, independent timeline edits after reload, the Creative/touch menu, real placement AudioBuffers and staged boss victory receipt/save-failure transactions. Combat rules and supplied assets retain their earlier validation.

Build the existing Electron, standalone and Windows HTML editions. Run `node tests/desktop/time-machine.mjs` against the packaged Linux runtime, then `node tests/desktop/biolizard.mjs`. Keep GPU checks separate from portable compression. Compare the extracted Windows application to that tested runtime before uploading.

## Earlier build notes

# Arena lighting and slide update — 2.32.0

Use Node 24.22.1 and npm 11.9.0. No dependencies or supplied media have changed. Run `npm test`, then `npx playwright test --config playwright.arena-lighting.config.js` and `npx playwright test --config playwright.biolizard.config.js` sequentially. The Titan captures stage live arenas to check AO depth ranges, quality/off toggles, shadows and renderer restoration. The Biolizard suite uses fresh real device inputs for slides, checkpoints and a complete unaccelerated keyboard-driven fight.

Build with the existing Electron, standalone HTML and legacy Windows launcher commands. Run `node tests/desktop/biolizard.mjs` against the matching packaged Linux app before compressing the Windows portable EXE. Verify its extracted application matches the tested runtime. Keep timed GPU checks separate from portable compression. Do not rebuild or deploy mobile.

## Earlier build notes

# Biolizard energy and animation — 2.31.0

Use Node 24.22.1/npm 11.9.0. Existing standalone, Windows HTML launcher and Electron commands remain valid. Plasma spheres and lightning are locally generated and instanced; no additional model/audio service or paid assets are needed. The committed derivative rig is rebuilt with Blender 4.3.2 and `scripts/rig-biolizard.py`, followed by `node scripts/embed-biolizard.mjs`.

Run `npm test` and `npx playwright test --config playwright.biolizard.config.js --workers=1`; after building, run `node tests/desktop/biolizard.mjs`. Run timed GPU checks sequentially before portable compression. The input policy must now read the visible high/low charge, slide high waves and jump low waves. It edits no gameplay state. The complete supplied recording is monitored through its real first loop boundary, whether that falls during play or the result screen. Pose/reference notes are in research/shadow-animation-2.31.0.md and BIOLIZARD-ANIMATION.md.

## Previous build notes

# Shadow / arena presentation — 2.30.0

Use Node 24.22.1/npm 11.9.0 and the existing Windows build commands. All effects, textures and scenery are generated locally; no audio/model service is used. Blender 4.3.2 regenerates the committed boss derivative with `blender -b --python scripts/rig-biolizard.py`. Its Defeat clip now lasts 6.5 seconds. Original supplied GLBs and MP3 remain byte-identical.

Run `npm test` and `npx playwright test --config playwright.biolizard.config.js --workers=1`. The dedicated suite includes a full input-only fight, full real-time recording loop and two real Web Audio rendering checks. `node scripts/shadow-pose-check.mjs OUTPUT` checks the real textured eye occlusion/poses in isolation. After building, `node tests/desktop/biolizard.mjs` checks the offline on-demand assets, audio checkpoint/relaunch and persistent rift closure. Run timed GPU checks sequentially, before portable compression, on software-rendered build hosts.

## Previous build notes

# Biolizard remaster — 2.29.0

Use Node 24.22.1/npm 11.9.0. The source and derived Biolizard GLBs are committed with notices and rig metadata. Regenerate only when needed with `blender -b --python scripts/rig-biolizard.py`; Blender 4.3.2 was used. Normal predev/pretest/prebuild hooks run `scripts/embed-biolizard.mjs`, embedding the derived GLB and exact supplied MP3. Desktop builds replace these payloads with on-demand same-origin local files. No external model/audio service is needed.

Run `npm test`, `npx playwright test --config playwright.biolizard.config.js --workers=1`, and after building the desktop app `node tests/desktop/biolizard.mjs`. The browser suite deliberately plays the entire approximately 206-second track through its real loop boundary, alongside an input-only complete fight. Use the existing standalone, Windows launcher and Electron build commands below. Packaging includes both new attribution notices.

## Previous build notes

# Shadow / Biolizard 2.28.0 build notes

The supplied Shadow GLB is checked in at `public/models/shadow/shadow.glb`. Predev/pretest/browser prebuilds run `scripts/embed-shadow.mjs`; the desktop local-asset builder uses the same GLB as an on-demand offline asset. Legacy specular/glossiness materials convert in memory for Three.js; the source file and binary textures/geometry remain unchanged. No external model service or paid generation is needed. See [SHADOW-BIOLIZARD.md](SHADOW-BIOLIZARD.md).

# Lord Verity — 2.25.1

Use Node 24.22.1/npm 11.9.0. Prebuild/pretest hooks embed the committed original Lord Verity GLB and the exact user-supplied MP3. Blender is needed only to regenerate the original mesh. Local/mobile packaging substitutes hashed asset URLs for model/audio data.

Run npm test and npx playwright test --config playwright.verity.config.js. The browser suite includes an unaccelerated full encounter with the actual supplied song and keyboard/controller/touch inputs. The production mobile test verifies cached offline assets and dance controls. Match clients and relay on protocol 8. Existing standalone, Electron, legacy Windows and mobile commands remain valid.

## Previous build notes

# Friends and dimensions — 2.24.0

Use Node 24.22.1/npm 11.9.0. Run `npm ci`, `npm test`, and `npx playwright test --config playwright.social.config.js --workers=1`. `npm run friends` starts the persistent account/friends/game relay; `npm run multiplayer` retains the classic relay. All clients and relay must use protocol 6.

Build with `npm run build:standalone`, `npm run build:desktop`, and `npm run build:desktop:legacy`. Set `DCSMCRAFT_SOCIAL_URL=https://your-service.example` during standalone/desktop builds to configure Friends by default. A game served directly by `npm run friends` discovers the same-origin service from `/health`. The in-game Connection Settings also accepts an operator's service address. See FRIENDS-REALMS.md for TLS, persistence, Docker/Caddy and Render deployment.

`python3 scripts/package-desktop-release.py --output DIR` packages the separate Windows editions, browser/source ZIPs and verification hashes. Do not distribute `data/`, account backups, TLS keys or local profiles.

## Previous build notes

# Multiplayer — 2.23.0

Use Node 24.22.1/npm 11.9.0. Run `npm ci`, `npm test`, then `npx playwright test --config playwright.multiplayer-update.config.js --workers=1`. The browser tests start a real relay and verify PvP, watching, media negotiation/fallback, guest Titan entry/exit and realm isolation. `npm run multiplayer` starts the relay for players (protocol 5). See MULTIPLAYER-UPGRADE.md.

Build both Windows editions using the existing standalone, Electron and legacy launcher commands below. `python3 scripts/package-desktop-release.py --output <directory>` packages the EXE, separate HTML launcher, browser and source. `npm run test:desktop` launches the packaged runtime and checks offline saves, import/export and both Titan portals.

## Previous build notes — 2.22.0

# Gameplay polish — 2.22.0

Use Node 24.22.1/npm 11.9.0. Run npm test, then npx playwright test --config playwright.gameplay-polish.config.js. Existing desktop regression and packaging commands remain valid. GAMEPLAY-POLISH.md documents changes, references and sound synthesis.

## Previous build notes

# Controls and achievement presentation — 2.19.0

The build commands below remain valid. This release adds `npx playwright test --config playwright.controls-ui.config.js` for notification, theme and free controller-cursor transactions. Run `npm test`, `npm run test:desktop:web` and `npm run test:desktop` for physics/targeting, encounter/regression and packaged-runtime coverage. The package script includes separate Windows runtime and HTML launcher downloads, browser/source ZIPs and checksums. See CONTROLS-UI-POLISH.md for scope and limitations.

## Previous release — 2.18.0

# Achievement update — 2.18.0

Use Node 24.22.1 / npm 11.9.0. npm ci, npm run build:standalone, npm run build:desktop (bundled Electron runtime), npm run build:desktop:legacy (previous browser-based launcher). Then python scripts/package-desktop-release.py --output OUTPUT_DIR produces separate runtime EXE, Windows HTML ZIP, Browser ZIP and Source ZIP, with payload checks and SHA-256 checksums.

npm test runs the unit suite. npm run test:desktop:web runs the existing progression/Titan browser regressions; npx playwright test --config playwright.achievements.config.js runs achievement UI/persistence/mobile/controller checks. npm run test:desktop tests the packaged app in an isolated profile. On Linux, use the matching Electron runtime and software WebGL; this does not establish native Windows/controller/GPU results. Main and the existing hosted mobile branch are not changed.

## Previous build notes — 2.17.0

# Offline desktop build — 2.17.0

Use Node 24.22.1 / npm 11.9.0. Run `npm ci`, `npm run build:standalone`, then `npm run build:desktop`. The new desktop output is `dist/desktop-app/DCSMCRAFT-2.17.0-Portable.exe`, with the complete runtime and local game assets bundled. Source and runtime details are in desktop/README.md and DESKTOP-STREAMING.md. The legacy browser-launcher command is explicitly named `build:desktop:legacy` and is not shipped as the desktop update.

Electron runtime archives are pinned to 45.3.0 and verified against explicit SHA-256 values. electron-builder 26.18.0 produces a standard user-level NSIS portable launcher; no signing certificate is configured. On Linux the game is tested in a matching Electron app, while native Windows launch remains unverified. Models, soundtracks and textures keep their original notices.

---

# Previous build/audit notes

# Reproducible source build

The review branch contains the unpacked application at the repository root. Its
baseline is the 667-file source archive from `downloads-v2.8.6`, commit
`696a15bc4310c3a5b2bb520eab615bb81fc6bbb1`; every imported file was byte-compared.
The remote default branch remains unchanged. No release or deployment is part of
this audit. Generated outputs stay in ignored `dist/`, `.desktop-cache/` and
`artifacts/`; supplied source assets remain under `public/` with their notices.

Use **Node 24 LTS, at least 24.22.1, and npm 11, at least 11.9.0**. The pinned,
verified combination is **Node 24.22.1 / npm 11.9.0**, recorded in `.nvmrc`,
`.node-version` and `packageManager`. Other Node/npm major versions are unsupported.

```sh
nvm install
nvm use
npm install --global npm@11.9.0
npm ci
npm test
npm run build
npm run build:standalone
npx playwright install --with-deps chromium
npm run test:smoke
```

`npm ci` must not change `package-lock.json`. The lock was regenerated with npm,
in an empty dependency directory, retaining all previous resolved versions.
`esbuild` is now an explicit build dependency at its existing resolved version.
No dependency was upgraded. Asset embedding and the terrain worker regenerate
from checked-in sources, including `pretest` generating the worker before unit
tests; no paid tool, external model download or credential is
required. CI executes these commands on Linux and does not publish anything.

`npm run dev` runs the development server. `npm run preview` serves the production
build. The standalone output is `dist/DCSMCRAFT-Standalone.html`: double-click it
in a desktop browser with WebGL 2. Singleplayer needs no server; public multiplayer
still needs a separately configured relay. Smoke tests serve the exact packaged
HTML over loopback because managed browser policies can block `file://` itself.

Optional Windows packaging: after the standalone build, set `DCSMCRAFT_ZIG` to
the compiler described in `desktop/TOOLCHAIN.json`, then run `npm run build:desktop:legacy`.
It cross-compiles the existing Windows launcher and verifies its embedded HTML
using a Linux extraction companion. This does not verify native Windows launch.
Full release ZIP packaging uses `python3 scripts/package-release.py --output artifacts`.
Packaging is local only; publication requires separate approval.

The local audit's save contract is in [SAVE-DURABILITY.md](SAVE-DURABILITY.md).
[AUDIT.md](AUDIT.md) records completed stages, verification and the continuation
checklist. `npm run test:regression` exercises the retained sandbox, Survival
co-op and Titan browser suites against the development server. Build standalone
first; leave source files unchanged during the run to avoid Vite hot reloads.
Those suites disable large-script tracing and use screenshots/assertions instead.

Mobile web app: `npm run build:mobile` writes `dist/mobile`. Serve all output files over HTTPS for iOS Home Screen installation and offline storage. See [MOBILE.md](MOBILE.md). The mobile build uses the same checked-in media as desktop, loaded separately; no external CDN is needed.


Wyvern 2.11.0 uses the checked-in optimized GLB at `public/models/wyvern/wyvern.glb`. `predev`, `pretest` and each browser/mobile prebuild regenerate its embedded payload automatically; Meshopt is decoded using Three.js's bundled decoder. No Sketchfab login, paid service, model download or extra runtime dependency is required. Asset provenance and optional animation authoring are documented in [WYVERN.md](WYVERN.md). Compact release archives, including mobile and model notices, can be reproduced after building with `python3 scripts/package-downloads.py --output artifacts`. The optional `--verify-manifest` flag checks a previously frozen build/test manifest before packaging.
