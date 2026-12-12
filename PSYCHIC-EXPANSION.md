# DCSMCRAFT 2.39.1

## Music and sneaking

The supplied Reigen theme plays from the beginning whenever you enter the
Spirits and Such office. It loops at the end and stops when you cross back
outside. Your Survival or Creative playlist resumes where it left off. Gameplay
menus keep the music playing, while Pause and Options suspend the current song.
The playlists move straight to the next track and recover from stalls.

Hold Shift to sneak on keyboard. The third-person model leans at the hips and
takes shorter steps, and the camera smoothly lowers and rises. The same pose
works in co-op and with armor or held items.

## Psychic combat and boss fights

Each discipline has its own casting choreography, sound and effects. Mob can
clear spirit bolts with a charged Repulsion. Teruki’s Wind Step strikes on
landing. Ritsu can pin several enemies before using Crush. Shō can extend
Backdraft by pairing it with Breakthrough. Tōichirō’s Red Guard converts blocked
damage into stored power. Serizawa can trade the umbrella shield for an
outward canopy burst. Dimple can heal and empower a possessed ally. Reigen can
set up a stronger Rush or Surprise Attack by dodging.

The case bosses each get three stages and a readable attack warning. Mogami
locks attacks to a spot and paints crossing lines. Tōichirō commits to a charge
lane and alternates it with energy volleys and a late meltdown. Dimple combines
root corridors with pollen circles. Step out of the marked area or use solid
terrain for cover. There is room to counterattack between patterns. The encounter
effects stay local to the fight and clear on departure or through **End Encounter**.

The three battlefields form at the existing Overworld encounters. They add no
permanent blocks and use the host’s collision and case ledger. Each boss has an
original defeat sequence. The Abilities dossier and the boss HUD use the bundled
Barlow Condensed typeface for headings and normal-width instructions for
readability. Move slots still use the device prompts and left/right position.

## Preview 5 character moves

| Discipline | What makes it play differently |
| --- | --- |
| Mob | Multi-target telekinesis, broad charged barriers, exorcism, and emotion-driven awakenings |
| Teruki | Air Whip cuts through a row of enemies. Charge for a wider arc. |
| Ritsu | Focused Pin immobilizes a target. Follow up with Crush for extra damage. |
| Shō | Bend Light to evade spirits outside close range, then charge a dash that bursts on contact. |
| Tōichirō | Build a reserve and spend part of it on Power Output or drain it on a larger radial release. |
| Serizawa | Cover allies with Umbrella Field, spend shield duration on a harder Counter, and fire charged business cards. |
| Dimple | Turn an ordinary enemy and direct it toward a specific hostile, or use Spirit Beam. |
| Reigen | Fan out salt, rush or feint, and briefly brace allies with Self-Defense Massage. |

The Abilities menu lists each move's inputs, energy, cooldown, and rank. Set **Ability bar side** to **Left** or **Right** above the moves. The setting persists across sessions. Earlier previews keep their saves and old mastery records. A replaced quick-cast slot and its mastery carry into the matching new move for the discipline equipped in that save.

The wardrobe keeps the classic player proportions. Each outfit has original facial pixels, and the hair relief follows the head within the original 32-pixel height. The same combat cues appear over the Overworld in first person and third person. Presets scale the density of arcs and sparks through bounded instanced batches.

The official anime profiles and episode summaries informed the likenesses and the roles of Reigen, Dimple, Serizawa, and the Suzukis. Timings, energy costs, and move combinations were designed for the game. [Official character guide](https://mobpsycho100.com/character/) · [Claw confrontation and stored energy](https://mobpsycho100.com/2nd/story/12.html) · [Final duel](https://mobpsycho100.com/2nd/story/13.html) · [Dimple and the Divine Tree](https://mobpsycho100.com/story/post-6)

## Preview 3 movesets

The Abilities screen separates the character roster, full moveset, and case journal. Locked disciplines can be inspected before their case is complete. Each move has an independent cooldown and mastery record. Active powers use the same host-validated simulation for keyboard, controller, and touch. Input is tied to the move pressed, so changing a selection cannot redirect a charged cast.

## Supernatural sites

Visit Reigen at the **Spirits and Such** office to open your case journal. The journal lists the entrance coordinates once the office is found. The office appears once per world on suitable open terrain. On suitable starts it is placed during world preparation. Cases accepted at the office can send you outside to fight.

Psychic Detection can lead you to a **Haunted House**, **Claw Listening Post**, or **Divine Tree Shrine**. **Supernatural Sites** enables new construction and **More Supernatural Sites** increases the share of signals with a landmark. Both settings are under World Options. Generation uses loaded chunks and checks building footprints for existing edits, structures, protected areas, and nearby occupants. Site blocks use ordinary world edits and persist through saves and multiplayer snapshots.

## Play

From the title screen, open **Skins** to browse 14 original outfits or import a 64×64 or 64×32 PNG. Outfit choice is cosmetic.

In the present Overworld, consult Reigen or open **Spirits and Such** from Pause. Existing worlds can enable **Psychic Encounters** in **World Options**. Open **Abilities** to inspect every character’s moveset, see how to unlock their discipline, and switch to an unlocked one. All moves in the active moveset are available from the ability bar. Their cooldowns are shown individually.

| Input | Action |
| --- | --- |
| Shift + 1 through 0 | Hold the number to charge its slot. Release the number to cast. |
| Controller left bumper + displayed button | Hold the displayed button to charge. Release the move button to cast. Tap the bumper by itself to step the inventory hotbar left. |
| Touch ability bar | Hold a move and release it to cast. |
| Backslash | Open Abilities after consultation. |
| Backtick and brackets | Cast or cycle the optional quick-cast move, configurable under Controls and effects. |
| Jump and crouch | Ascend and descend during psychic flight. |

Creative players can try all disciplines after consulting and summon boss practice encounters from **Encounters**. Use **End Encounter** to dismiss a practice fight or your active boss case.

## Implementation

- The wardrobe adds original pixel art, searchable collections, favorites, recent outfits, PNG import, and live model previews. The shared player rig applies the same textures in first person, third person, and previews. Built-in outfit IDs use the existing multiplayer poses.
- The office has seven optional cases, four supernatural enemy types, and three bosses. Bosses have escalating phases, health bars, telegraphs, and original synthesized scores. Regional anomalies use the world seed and spawn near loaded, eligible sites. Case spawns and practice summons use safe ground.
- Ten core abilities and eight disciplines share the existing movement, collision, and hit systems. Mastery, energy, emotional pressure, recovery, 100% and ???% states, Tōichirō's stored power, and Reigen's late borrowed-power reward are tracked independently of cosmetics.
- Physics, projectile sweeps, energy, cooldowns, targets, and rewards resolve on the existing world host. Psychic actions use the established relay and realm lifecycle. Existing saves can open with the feature disabled. Psychic progression is versioned and transient combat state resets when a save loads.
- World generation, terrain streaming, base assets, and other encounter assets retain their existing paths. Psychic effects use seven bounded instanced batches. Enemy and projectile counts are capped and score notes are scheduled only near the current audio time.

## Files

| Area | Source |
| --- | --- |
| Expansion modules | `src/psychic-{data,state,combat,world,visuals,audio,ui,skins,sites,site-layouts}.js`, `src/wardrobe-png.js` |
| Wardrobe and rendering | `src/{ui,skins,skin-art,skin-preview,player-model,renderer,models}.js`, `src/style.css` |
| Simulation, saves, and multiplayer | `src/{data,main,physics,simulation,hostile-combat,coop-survival,multiplayer,world-rules,encounter-catalog,encounter-end,audio}.js` |
| Verification | `tests/psychic-expansion.test.js`, `tests/browser/psychic-expansion.spec.js`, historical preservation and wardrobe assertions |

## Preview 3 verification

The full Node regression suite passed 1,214 tests. Browser checks exercised direct keyboard casting, the case journal and saves, guest casting through the relay, controller moves, and touch charging and release. The final packaged desktop build opened Abilities and cast Barrier on Linux. The Windows executable contains the same application payload. Native Windows execution and physical controller and touch hardware remain unverified.

## Preview 2 verification

All 1,213 Node regression tests passed, including protection for edited tiles, persistence, world settings, and deterministic landmark selection. Chromium verified the physical office, Reigen's interaction, an outdoor case start, and the case and site records in the saved world. The packaged Linux desktop generated and saved the office. The Windows executable carries the same application payload. Its launch on Windows remains unverified.

## Preview 1 verification

- The full Node regression suite passed all 1,210 tests. The expansion tests cover save normalization, ability costs, ally protection, collision, awakening, all case transitions, Creative summoning and ending, and host authority.
- Two Chromium playthroughs verified PNG import, wardrobe filtering, a charged cast and successful first case, reload persistence, and a guest cast resolved by a host through the real relay.
- The Windows x64 portable executable was built and its embedded game was verified. The same desktop payload launched on Linux and imported an existing backup as a separate world. The longer desktop smoke run stopped at its imported-world lookup, so its later arena checks are unverified for this preview.

## Scope

The pause-menu shortcut also opens the office services. Psychic boss battlefields take place in the Overworld. The Supernatural Sites option covers the office, haunted houses, Claw posts, and Divine Tree shrines. Personal PNG skins stay on the importing device. Psychic offenses target hostile NPCs. Direct psychic PvP, cinematic animation clips, and independent bloom, distortion, and camera-shake controls remain outside this build. Large-party latency and sustained high-intensity performance need profiling on real hardware.
