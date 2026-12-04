# Shadow arena: original sound design, 2.30.0

Research checked 2026-12-04. Implementation: `src/biolizard-sfx.js`.
Every effect is newly generated from mathematical oscillators, seeded filtered
noise, envelopes and short reflections. No proprietary sample, archive, voice,
impulse response, paid asset or network audio is used. The supplied music source,
its start position and its end-to-start loop are outside this module.

## Sources and what they establish

1. [The Sounds Resource — SA2: Battle, Sound Effects, asset 401965](https://www.sounds-resource.com/gamecube/sonicadventure2battle/asset/401965/).
   Accessed the HTML catalog only, **not** its ZIP or WAV files. The page exposes
   community filenames under `Sound Effects/` including:
   - `Misc and Menu/1/000...DamageRingScatter.wav` and `006...Ring.wav`.
   - `se_ch_sn_SONIC SHADOW AMY METAL/002...Jump - Shadow.wav`,
     `009...Homing Attack.wav`, `010/011...Homing Attack Whoosh`,
     `013...Spindash Away.wav`, `016/017...Spindash Charge...Begin/Loop`.
   - `Character Sounds - Common/008...Rail Grind Land Collide.wav`,
     `025...Grind Rail Begin/Loop`, `026...Grind Rail Fast Begin/Loop`.
   - `Bosses/se_ac_lb1_BIOLIZARD/006...damage.wav`,
     `007...Biolizard Dark Matter Begin/Loop`, `010/011/012...Biolizard Egg`,
     `013...Biolizard Rumble Begin/Loop`, `014...Biolizard Breathe Begin/Loop`,
     and multiple explosions and generic `Biolizard Sound` entries.
     These labels substantiate separate cue families and onset/loop distinctions.
     They do not prove exact pitch, timing, sound-bank identity, waveform character,
     or which generic Biolizard entry is a roar. Community labels are not official
     Sega metadata; the page's comments also flag missing sounds.
2. [The Sounds Resource — SA2: Battle game catalog](https://www.sounds-resource.com/gamecube/sonicadventure2battle/).
   Confirms that SFX and Shadow voice assets are separate listings. This design
   uses no speech, character quotes or impersonated vocal recordings.
   The [Dreamcast catalog](https://www.sounds-resource.com/dreamcast/sonicadventure2/)
   presently lists zero assets, so it cannot verify original Dreamcast sound IDs.
3. [Sonic Adventure 2 — gameplay](https://en.wikipedia.org/wiki/Sonic_Adventure_2#Gameplay).
   Describes Sonic/Shadow homing attacks, rail grinding and ring-based damage
   protection. Used to distinguish collectible feedback from damage scatter,
   targeting motion from impact, and rail entry from sustained travel.
4. [Shadow the Hedgehog — development](https://en.wikipedia.org/wiki/Shadow_the_Hedgehog#Concept_and_creation).
   Documents speed-skater inspiration for Shadow's movement/design. This
   motivates restrained propulsion/air-skimming movement audio rather than
   ordinary running footsteps; it does not establish a dedicated SA2 skate loop.
5. [Sega Sonic Channel — Shadow](https://sonic.sega.jp/SonicChannel/character/shadow.html).
   Primary character context: Shadow debuted in SA2 and rivals Sonic's abilities.
   The page does not supply technical audio measurements or a sound library.

Fandom pages returned HTTP 402, Sonic Wiki Zone requests were blocked, and Sonic
Retro returned an Anubis challenge. These were not used as verified evidence.
The attempted Steam/Sega manual URLs did not yield a manual. No footage/audio
was auditioned, so this is reference-informed **original synthesis**, not a
listening-verified SA2 restoration or an exact recreation of its cues.

## Cue distinctions and original implementation

| Cue / API type                  | Original design and purpose                                                                                                                                                                              |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ring pickup, `ring`             | Two staggered bright metallic tones with inharmonic upper partials; fast onset, brief sparkle. Not a copied Sonic ring waveform.                                                                         |
| Ring loss, `ring-loss`          | Seven descending, staggered chimes; audibly broader than a pickup. `damage` layers this with a low impact, so callers should avoid sending both for the same hit.                                        |
| Air-shoe skating, movement      | Quiet periodic air/propulsion texture with a three-beat pulse. Speed smoothly changes pitch and level; grounded skate/slide only. This is an original movement layer, not a verified original-game loop. |
| Jump, `jump`                    | Rising rounded electronic spring plus a short air puff, distinct from the spinning attack.                                                                                                               |
| Spin, `spin`                    | Rising modulated spin with pulsing filtered air. No sample or quoted charge sequence.                                                                                                                    |
| Homing, `homing`                | Fast downward, roughened electronic sweep plus sharp whoosh. Separate from contact damage.                                                                                                               |
| Rail, `grind` + movement        | Bright scrape/contact transient then metallic periodic friction; sustained layer exists only while on the rail.                                                                                          |
| Contact, `impact` / `boss-hit`  | Noise crack, descending bass body and short debris tail. Boss hit has more mass and resonance; neither is a roar.                                                                                        |
| Biolizard, `roar`               | Synthetic low growl, irregular sidebands and filtered breath. The reference catalog confirms breath/rumble families but does not identify an exact roar entry.                                           |
| Energy shot, `shot`             | Short rough descending energy body, upper electronic crack and noisy vapor tail; no long-lived projectile source.                                                                                        |
| Egg, `egg`; rail exit, `launch` | Small upward burst / fuller rising propulsion; distinct from ring pickup and homing contact.                                                                                                             |
| `boss-defeat`                   | 1.5 s falling synthetic growl and machinery strain. Sent at victory start.                                                                                                                               |
| `collapse-impact`               | 1.35 s low body impact with short debris rattles. Main sends at victory age approximately 2.5 s.                                                                                                         |
| `machine-stop`                  | 1.35 s descending motor whine, sputter and final short crack. Main sends at approximately 5 s; stops the rumble loop.                                                                                    |
| `rift-close`                    | 1.25 s inward sweep, fracture transient and original crystalline debris. This is an original Overworld-exit effect, not a claimed SA2 cue.                                                               |

The new defeat/collapse/machine-stop sequence is original scene scoring for this
encounter; it is not claimed to reproduce an original SA2 death sequence.
All synthesized one-shots are at most 1.5 s (sample rounding aside). There are no
JS timers or delayed source starts: delayed layers are inside bounded buffers.

## Integration contract

```js
import { BiolizardSfx } from "./biolizard-sfx.js";
// Main owns this bus's effectsVolume and its connection to game.audio.master.
const sfx = new BiolizardSfx(context, effectsBus);
sfx.prepare(); // optional: generate/cache buffers during existing preparation
sfx.event(event.type, event); // also accepts sfx.event(event)
sfx.movement(session, playing);
sfx.silence(); // pause/leave: approximately 35 ms release
sfx.dispose(); // terminal cleanup; does not close context/disconnect shared output
```

`new BiolizardSfx(game)` is also supported and waits for the existing
`game.audio.context/master` to become available. That form owns its internal
effects-volume gain. `new BiolizardSfx(context, output, settings)` optionally
does the same. **Do not supply settings when the caller's output already applies
effectsVolume.** Overall volume always belongs to the existing shared master;
this module never sets the master gain. `prepare()` may be called during existing
audio preparation to build/cache the procedural bank before the first action.
Alternatively construct with no arguments, then call `prepare(context, output)`.
Binding cannot change after its routing has been built; use a new instance for
a different context/output. `ready()` remains available for preparation as well.
No new AudioContext is created or resumed. Callers own unlock/resume policy.

`event('stage', {stage:'victory'})` aliases `boss-defeat`; use either that stage
event or an explicit defeat event. Same-type events within 55 ms (rings 28 ms)
coalesce. Regular cues retain the simulation's existing names. Aliases:
`ring-pickup`, `ring-scatter`, `spin-dash`, `rail-grind`, `energy-shot`,
`biolizard-roar`, `land`. Unknown types are ignored.

Optional event parameters:

- `intensity` scales level, bounded to 0–1.2; `pan` is limited to ±0.65.
- `position:{x,y,z}` plus `listener:{x,y,z,right:{x,y,z}}` enables subtle
  listener-relative stereo and gentle distance attenuation. The caller supplies
  the right vector to avoid guessing camera conventions. Missing stereo-panner
  support falls back to mono. Ring pickups alternate a very small stereo offset.

`movement` reads existing `stage`, `age`, `action`, `rail`, `time` and
`player.{speed,y}`. It runs a subdued rumble during victory ages 0–5 s, then fades
it. `playing=false` releases **all** owned one-shots and loops. Main may keep
passing `playing=true` through the victory sequence independently of music/UI
state. Call explicit `spin`, `roar`, or landing events at their animation beats;
the module does not invent gameplay events or modify the session.

Audio path: buffer → envelope gain → optional stereo pan → smooth bounded
waveshaper → owned effects gain → supplied output. Peak-normalized source buffers
stay below 0.761; the waveshaper bounds overlap below 0.84 before effects/master
gain. High-pass cleanup removes DC/sub-bass. Attack ramps, zero one-shot
endpoints, short reflections and release ramps prevent hard switching. Twenty
tracked sources maximum; an overload retires an older transient, drops the new
request and keeps the source tracked until its end callback. Periodic movement
tiles avoid zero-padding seams. Context-keyed procedural buffer caching avoids
regeneration on retries; disposal releases live routing and source references.

## Verification

- `node --test tests/biolizard-sfx.test.js`: waveform bounds/tails/DC at 22.05,
  44.1 and 48 kHz; deterministic distinct variants; spectral family separation;
  periodic loop boundaries; real routing ownership modeled with graph fakes;
  live effects gain, mono fallback, positional behavior, bounded voice count,
  victory timing, pause cleanup and idempotent disposal.
- `tests/browser/biolizard-sfx.spec.js`: two real Chromium OfflineAudioContext
  tests passed. They render all 17 cues together, confirm bounded mixed output,
  exact external effects/master gain scaling and mutes, stereo direction, natural
  cleanup, and pause release of the defeat cue plus rumble. They also check the
  final release has no abrupt waveform step. No listening test is claimed.
