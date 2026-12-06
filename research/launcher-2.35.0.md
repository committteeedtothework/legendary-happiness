# Launcher reference research · 6 December 2026

The attached screenshot supplies the visual reference: dark left navigation, top Play/Installations/Patch Notes/FAQ tabs, an original game hero image, a large green play control, a version picker and a bottom download status area. The implementation uses DCSMCRAFT's original branding, font and rendered game characters; it does not ship the screenshot's Minecraft marketing art.

Sources read:

1. [Minecraft's official download and launcher FAQ](https://www.minecraft.net/en-us/download). It describes a launcher as a hub for downloading new versions, launching games and managing profiles, and says updates are checked when starting. This informs the version library and automatic GitHub refresh.
2. [Minecraft Wiki: Minecraft Launcher](https://minecraft.wiki/w/Minecraft_Launcher), sections Home, Java Edition and Installations. It describes version/installation selection, custom named installations, search/sort, game-directory choices, folder access, patch notes and offline launch after download. Its historical-version guidance recommends separate directories and world backups. This informs independent installation profiles and keeping worlds when uninstalling game files.
3. [GitHub REST: list releases](https://docs.github.com/en/rest/releases/releases#list-releases). The launcher reads paginated published releases and asset names/sizes/digests; it excludes drafts and non-game upload tags. Release-body download links retain the older distribution branches. A bundled verified catalog supports offline browsing.
4. [Electron security recommendations](https://www.electronjs.org/docs/latest/tutorial/security) and [process model](https://www.electronjs.org/docs/latest/tutorial/process-model). Network/download/execution/file access stays in the main process, behind a restricted preload bridge. The UI has no Node integration or arbitrary network access. Historical pages use a separate sandboxed game window/process and profile.

Observed archive inventory: 72 past published game releases, from 1.4.1 to 2.34.0. All 72 selected official download URLs were fetched through their first bytes and returned actual PE/ZIP/HTML content. There are 101 supported download plans in the bundled catalog, each pinned to SHA-256 from release digests, publisher manifests or full archive hashing. The non-game `verity-model-upload` entry is excluded. Unpublished internal experiments are not presented as playable releases.

Not copied: Microsoft/Xbox sign-in, purchases/subscriptions, Minecraft logos, remote advertising, or Minecraft authentication. DCSMCRAFT is a separate game. New public DCSMCRAFT versions are discovered automatically through the same release feed; installing one does not replace an older installation or its worlds.

The old Minecraft help-center installation URL resolved to a navigation shell without article text in this environment, so it was not used as evidence for installation behavior.
