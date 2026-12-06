# DCSMCRAFT Launcher 1.0.0

Run **DCSMCRAFT-Launcher-1.0.0-Portable.exe** on Windows 10/11 x64. It has its own bundled runtime. Choose a version, then **Install & Play**. Later launches use **Play**. The launcher includes an offline catalog of every previous published game release; new published versions appear automatically when it checks GitHub.

The layout follows the supplied launcher reference: dark game/news sidebar, Play, Installations, Patch Notes and FAQ tabs, original DCSMCRAFT artwork, a version selector, and a large green play button. The bottom bar reports download, checksum and installation progress. Downloads can be paused, resumed or cancelled. Search the library to find older versions; create named installations for separate worlds.

Recent versions retain their original portable game executable. Older HTML/browser releases get a dedicated `DCSMCRAFT-<version>.exe` with the bundled runtime and their exact archived game files. They do not need an installed browser. Hard links share runtime files when supported; copying is the fallback. Each installation has its own executable and world profile. The launcher can be closed while a game runs.

The default library is `%LOCALAPPDATA%\DCSMCRAFT\Launcher`. Installations live under `installations\<id>`, with game files in `game` and the isolated browser/IndexedDB save profile in `worlds`. **Remove** deletes the downloaded game files and keeps that world folder. Reinstalling reuses a verified cached download. Offline play works for installed versions, including after restarting the launcher.

Existing desktop/browser worlds stay in their original profiles. Export a world backup from the previous game and import it in the chosen installation. Keep a backup before using a world in an older version. The launcher does not downgrade or silently share saves between versions.

The release feed is `https://api.github.com/repos/committteeedtothework/legendary-happiness/releases`. It reads all pages, excludes draft/non-game entries and finds official release assets or historical distribution links. Each bundled archive is pinned to a SHA-256 checksum; newly published release assets use GitHub's digest. Downloads use temporary files, range-based resume, length and checksum checks, then install into a staging folder before becoming playable. No new game release requires a launcher code change when it follows the existing asset naming convention.

All 72 previous published game-release download links were checked. All 101 historical download plans have pinned SHA-256 checksums. Internal unpublished experiments are not advertised as releases. The current 2.35.0 game is added beside them; the model-upload placeholder is excluded.

## Building and verification

Use the repository's pinned Node/npm versions. `npm run build:launcher` packages Linux and Windows runtimes already cached by `npm run build:desktop -- --unpacked-only`; `npm run build:launcher -- --app-only` verifies the application bundle without platform runtimes. `scripts/launcher-builder.config.cjs` produces the separate portable launcher EXE from `dist/launcher/win-unpacked`.

Run `npm run test:launcher`. For the native integration checks, build the current standalone game and launcher, run `python3 scripts/prepare-launcher-fixtures.py`, then `node tests/desktop/launcher.mjs`. The fixture server serves the exact pinned historical files and current game bytes; checks cover installation, separate processes, saves, uninstall/reinstall, cache reuse, future release discovery and offline relaunch. It does not claim Windows-native execution. The same application ASAR is packaged for Windows and Linux. `node tests/desktop/launcher-online.mjs` checks the live public release API and verifies an actual historical archive download. The managed Cloud proxy requires its specific test CA SPKI through `DCSMCRAFT_TEST_CA_SPKI`; this is test-only trust, and shipped TLS validation is unchanged.

See [research/launcher-2.35.0.md](research/launcher-2.35.0.md) for research and source boundaries. The launcher, pixel font, branding and hero render are original project assets. No Minecraft marketing artwork or Microsoft account system is included. Both Windows executables remain unsigned; native Windows execution must be checked on Windows.
