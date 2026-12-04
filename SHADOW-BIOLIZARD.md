# Shadow and the Biolizard — 2.28.0

A separate, singleplayer Sonic Adventure 2 inspired encounter. A **Rift in Time and Space Anomaly** appears as a jagged, luminous tear in clear Overworld terrain. Approach and press E, use the displayed controller interaction, or tap its prompt. Pause → Summon Encounters → Biolizard · Shadow can place another safe nearby entrance. The rift never edits terrain or world generation. Its location is saved with the world.

You play as Shadow using the **exact user-supplied** `shadow_sonic_x_shadow_generations.glb`: 9,803,056 bytes, SHA-256 `9cf805c10e856166526c2f163a03b70b34cc93b8cb3c7e4a44f96bf832598357`. Its twelve meshes, thirteen embedded images, and 189-joint skeleton are preserved. Its legacy specular/glossiness materials receive an in-memory compatibility conversion for the current renderer; the source GLB and embedded texture/binary payload are unchanged. It contains no animation clips; original procedural animation poses the supplied skeleton for idle, skating, jumping, somersaults, homing attacks, grinding, damage and victory. This is not an imported animation set.

The original recreated boss and chamber use the supplied Adventure 2 screenshots: a long orange-brown reptile with broad jaws, dark belly, four heavy limbs, tapered tail, implanted plates, neck cables and a red life-support core. The circular stone walkway has two real water-channel gaps, a dark hexagonal chamber, overhead machinery and conduits, and an artificial Emerald shrine. These are original reference recreations, rather than extracted game models.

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

Shadow model: **Guilherme Navarro / guinavarro.al**, [Sketchfab source](https://sketchfab.com/3d-models/shadow-sonic-x-shadow-generations-7c0a7ff34e444ebd9ebaff97c6e703b0), licensed in the supplied GLB metadata under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Runtime procedural animation is added; the supplied GLB is byte-identical. See `public/models/shadow/NOTICE.txt`. Sonic and Shadow are SEGA characters. No Sonic Adventure 2 music, video, extracted boss model or stage assets are bundled. The chamber score and effects are original synthesis and obey the existing audio settings.
