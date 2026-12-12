# DCSMCRAFT 2.39.0-preview.3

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

- The wardrobe adds pixel art, searchable collections, favorites, recent outfits, PNG import, and live model previews. The shared player rig applies the same textures in first person, third person, and previews. Built-in outfit IDs use the existing multiplayer poses.
- The office has seven optional cases, four supernatural enemy types, and three bosses. Bosses have escalating phases, health bars, telegraphs, and original synthesized scores. Regional anomalies use the world seed and spawn near loaded, eligible sites. Case spawns and practice summons use safe ground.
- Ten core abilities and eight disciplines share the existing movement, collision, and hit systems. Mastery, energy, emotional pressure, recovery, 100% and ???% states, Tōichirō's stored power, and Reigen's late borrowed-power reward are tracked independently of cosmetics.
- Physics, projectile sweeps, energy, cooldowns, targets, and rewards resolve on the existing world host. Psychic actions use the established relay and realm lifecycle. Existing saves can open with the feature disabled. Psychic progression is versioned and transient combat state resets when a save loads.
- World generation, terrain streaming, base assets, and other encounter assets retain their existing paths. Psychic effects use three bounded instanced batches. Enemy and projectile counts are capped and score notes are scheduled only near the current audio time.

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

## Preview limits

The pause-menu shortcut also opens the office services. Dedicated boss arenas, additional supernatural buildings and portals, and cinematic story sequences remain incomplete. Personal PNG skins stay on the importing device. Psychic offenses target hostile NPCs. Direct psychic PvP, cinematic animation clips, and independent bloom, distortion, and camera-shake controls remain outside this build. Large-party latency and sustained high-intensity performance need profiling on real hardware.
