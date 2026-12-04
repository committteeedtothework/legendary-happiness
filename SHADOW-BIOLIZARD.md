# Shadow and the Biolizard — 2.29.0

A separate, singleplayer Sonic Adventure 2 inspired encounter. A **Rift in Time and Space Anomaly** appears as a jagged, luminous tear in clear Overworld terrain. Approach and press E, use the displayed controller interaction, or tap its prompt. Pause → Summon Encounters → Biolizard · Shadow can place another safe nearby entrance. The rift never edits terrain or world generation. Its location is saved with the world.

You play as Shadow using the **exact user-supplied** `shadow_sonic_x_shadow_generations.glb`: 9,803,056 bytes, SHA-256 `9cf805c10e856166526c2f163a03b70b34cc93b8cb3c7e4a44f96bf832598357`. Its twelve meshes, thirteen embedded images, and 189-joint skeleton are preserved. Its legacy specular/glossiness materials receive an in-memory compatibility conversion for the current renderer; the source GLB and embedded texture/binary payload are unchanged. It contains no animation clips; original procedural animation with smoothed movement transitions and two-link leg placement poses the supplied skeleton for idle, skating, jumping, somersaults, homing attacks, grinding, damage and victory. This is not an imported animation set.

The boss now uses the user-supplied **biolizard.glb** by **sebyseb / saskatoon.sebastian**, listed as CC BY 4.0 in its metadata. The exact source is retained at `public/models/biolizard/biolizard-source.glb` (439,812 bytes, SHA-256 `ff9360617d38ce881ac64d7f2525ba13152d91213275c45d6985acfa432c695d`). Blender adds an original twenty-bone rig with blended weights and six clips: Idle, Chase, Barrage, Exposed, Hurt and Defeat. Its fourteen textured meshes, UVs and 3,128 source triangles are retained; this update improves articulation, shading and presentation without inventing higher-resolution source geometry. The exported derivative and hashes are documented in `model-info.json`. Head, jaw, feet, tail and life support have separate animation controls. The grind rail and Shadow's path now use the same curve.

Both actors cast soft shadows. Texture filtering, skin/metal roughness, a pulsing core, chamber lights, stone relief and full-resolution FXAA on graphics levels 3–5 improve readability. Lower graphics levels retain their existing resolution preference; level 2 uses smaller shadow maps and level 1 omits real-time shadows. All arena renderer settings are restored after drawing. The circular walkway still has two real water-channel gaps, an original hexagonal chamber, overhead machinery/conduits and an artificial Emerald shrine. These chamber assets remain original reference recreations.

The HUD follows the supplied Adventure 2 screenshots: an outlined MM:SS:FF clock, gold ring counter, blue Enemy bar with white border, large boss title/subtitle and a lower-left Shadow badge. It displays the actual six-hit progress rather than an invented life count. Objective, pause and touch controls remain available.

## Fight

The boss takes six successful weak-point homing attacks. Circle away from its head and tail. Jump across the two water channels. When it tires, its life-support pipe glows: jump near the head, press Homing Attack to reach the pipe, grind upward, and press again to hit the red back core. Early attacks cannot damage its protected body.

After damage it adds energy volleys: jump low projectiles and somersault under high ones. Later openings produce pink targets. Chain fresh homing presses upward, then hit the back core; the reachable core takes priority over surrounding targets. The last hit introduces low gravity. Move and hold Jump to float upward, using the pink targets to reach the core. Each opening and phase remains readable through its objective, targeting marker, animation and original sound cues.

Shadow begins with thirty arena rings. Arena pickups and scattered-ring recovery are separate from inventory. Damage scatters up to twenty rings and grants brief invulnerability. Taking another hit with no rings ends the attempt. Retry restarts only this fight. Returning after a win records completion and best time; returning or losing never removes Overworld health, inventory, XP or equipment. There is no item reward to duplicate.

## Controls and saving

- WASD / configured left stick: move relative to the circular arena. A/D circle; W moves inward; S moves outward.
- Space / configured Jump: jump; press again in the air for Homing Attack.
- X / left click / configured Attack: Homing Attack.
- Ctrl / configured Crouch: somersault under high shots.
- Shift / configured right trigger: faster skating.
- Escape / configured Pause: pause, controls, retry, safe return, or Save and Quit.

Controller enablement, presets, custom bindings, dead zones and curves use the existing controller settings. In-fight prompts follow the connected controller family. Touch devices get separate arena movement and action buttons. Pause, focus loss and backgrounding stop the local simulation and sound. Held homing inputs cannot automatically chain targets. Very short keyboard, mouse and touch action presses are buffered until the next simulation step.

World autosaves include the active arena checkpoint, including partial grinding/homing, rings, pickups, boss phase and projectiles. Reopening the world resumes it. Existing worlds without this optional field still load normally. Malformed arena checkpoints are rejected. The Overworld player remains at the saved rift position throughout; arena simulation and rendering do not run Overworld survival, terrain editing, entities or inventory actions. Main, deployed mobile and the Giganto/Wyvern rules and assets remain unchanged.

## Research and attribution

The attached screenshots supplied the visual context. Web research consulted the readable [Adventure 2 final-boss guide](https://www.ludo.guide/guide/sonic-adventure-2/last-3) and indexed Adventure 2 strategy descriptions from [IGN](https://www.ign.com/wikis/sonic-adventure-2/Boss_Strategies), [GameFAQs](https://gamefaqs.gamespot.com/ps3/677333-sonic-adventure-2/answers/593345-how-do-i-beat-biolizard) and [Sonic Wiki Zone](https://sonic.fandom.com/wiki/Biolizard_(Sonic_Adventure_2)). Search results independently describe the ring-shaped arena, two water streams, mouth/tail chase, low/high energy shots, grinding the life-support pipe, pink-target chains and the floating final phase. Some original sites blocked direct retrieval; no claim is made to have played their video footage. Guide wording/count inconsistencies were not treated as exact phase specifications. This adapts the original six-hit battle to DCSMCRAFT proportions, camera and input systems.

Shadow model: **Guilherme Navarro / guinavarro.al**, [Sketchfab source](https://sketchfab.com/3d-models/shadow-sonic-x-shadow-generations-7c0a7ff34e444ebd9ebaff97c6e703b0), licensed in the supplied GLB metadata under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Runtime procedural animation is added; the supplied GLB is byte-identical. See `public/models/shadow/NOTICE.txt`. Sonic and Shadow are SEGA characters. The supplied Biolizard model is by **sebyseb**, [Sketchfab source](https://sketchfab.com/3d-models/biolizard-83804e89f2f34c49a1334556ab695114), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See `public/models/biolizard/NOTICE.txt` for modifications. The original arena effects remain synthesized; the soundtrack is now the supplied recording described below. No reference screenshots or video footage are bundled. SEGA retains character/design rights.

## Complete supplied soundtrack

The user-supplied **Boss: Biolizard — Sonic Generations 3DS [OST]** MP3 is stored byte for byte at `public/audio/biolizard/boss-biolizard.mp3`: 8,247,516 bytes, SHA-256 `2dad09ed199b80a205c91b3fdd91cfdb4086a2213e62b1e3f21b7ea14c0b9270`. A fresh fight starts at 0:00, plays the complete approximately 3:26 recording at normal speed and loops only at its full decoded end. Phase changes never seek or restart it. It continues on the result screen so a completed recording can loop there too. Pause/focus loss freezes the real playhead; resume continues it. Save and Quit stores the offset, including after loops. Restart fight or a new visit starts from zero. Return to Overworld stops and releases the arena source.

Pause → Arena Music toggles this encounter's soundtrack without altering the Overworld music preference. Master/music volume still apply. Overworld music, ambience and active jukebox playback are suspended during the encounter and follow their existing resume behavior on return. Browser/standalone builds embed the recording; desktop uses a bundled on-demand local asset. No online media request is needed. This supplied recording is third-party material and outside the project's MIT license; see its NOTICE.txt.
