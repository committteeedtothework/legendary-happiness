# Lord Verity — 2.27.0

Lord Verity appears on safe open Overworld ground after about 90 seconds, with a ten-minute revisit cooldown. Nearby eligible players remain in place for the encounter. A new visit has 2.4 seconds of Ready, the complete 140.8-second recording, and a three-second departure: about **2 minutes 26 seconds** in total. Pause → Summon Encounters also offers manual entry when the usual safety and host requirements are met. No terrain is cleared or replaced.

## Controls and timing

- Keyboard: **A/Left**, **D/Right**, **W/Up**, **S/Down**. Space and F also activate Down. Escape pauses.
- Controller: left stick or D-pad in all four directions. The mapped Jump button also activates Down. Return the stick to neutral before repeating a direction.
- Touch: the four input buttons. Pause remains available, and touching restores touch input after using a controller.

The highlighted input stays until a matching fresh press is accepted. Missed beats leave it waiting; early presses never trigger later automatically. Perfect timing is within 0.10 seconds and Good within 0.22 seconds. The bar shows the current timing window, and mistimed presses receive Early/Late feedback. Holding a key, button, stick or touch contact cannot repeat a score.

The remastered grid is **104 BPM**, with the supplied recording's measured 0.08-second phase offset. There are 244 scored beats and a maximum of 488 points. At least 244 points earns one emerald and five XP, once per visit. The choreography follows the recording while inputs score separately. Movement, camera, inventory and combat controls return afterward. Unsafe support, death or dimension changes cancel the visit safely.

The song is prepared during Ready and starts from **0:00** when dancing begins. Its real playhead drives the host encounter clock and both local dancers, preventing drift after a slow frame. Pause preserves the actual playhead. Re-enabling muted music catches up to the current timeline. Model animation also freezes immediately in singleplayer pause.

## Model and choreography research

The original reference recreation now has **54,936 triangles and 20 bones**, including an animated jaw and cane, with named Idle, VerityDance and Bow clips. It has a bald ochre skull, recessed sockets, uneven teeth, a broad white hat, two gold sleeve bands, long white coat and white shoes. The supplied creator image **HR8ot6macAAD3sM.webp** guides the appearance. Horror Skunx and ThatMob retain their character ownership; this GLB is an original DCSMCRAFT mesh.

The references were accessed and inspected during this update:

- [Horror Skunx — official Master of Humanity music video](https://www.facebook.com/RealHorrorSkunx/videos/lord-verity-master-of-humanity-song-verity/1590571452522578/) — full 140.75-second creator upload.
- [Horror Skunx — official dance tutorial](https://www.facebook.com/RealHorrorSkunx/videos/lord-verity-dance-tutorial-lordverity-verity/1112768507907187/) — 64-second demonstration and spoken instructions.
- [Original YouTube music-video listing](https://www.youtube.com/watch?v=lhCPiauHI-g).

The filmed routine includes the hands-on-hips step/dip, forward hand pulses, right-arm reach with the opposite knee raised, and hip pulses. The full timeline also retargets the hat tip, cane solo, turn, kneeling/drop passages, shuffle, forward lean, dialogue gestures, raised-arm accents and finishing point. Verity and the player have separate pose tracks on the same timeline. These are hand-authored adaptations of the visible performances to the game's proportions; during close-up/cutaway shots, the last readable full-body gesture continues.

| Creator video time | Reference movement |
| --- | --- |
| 0–3.46 s | Hat tip and introduction |
| 3.46–12.69 s | Cane sweep, solo turn and reach |
| 13.85–24.8 s | Kneel/drop and raised-hand accents |
| 31.15–40.38 s | Shared chorus routine |
| 40.38–49.62 s | Cane shuffle and forward lean |
| 54.23–68.08 s | Drop, recoil and domain gestures |
| 68.08–86.54 s | Shared chorus routine |
| 86.54–113.08 s | Question/answer gestures and refrain |
| 113.08–133.85 s | Final chorus and raised-arm accents |
| 133.85–140.75 s | Finishing point |

Audio-envelope comparison between the official video and supplied MP3 peaks at a **0.08-second offset** (normalized correlation about 0.9994). The 104 BPM phrase grid aligns the chorus and verse boundaries. `scripts/build-verity-choreography.py` writes the shared pose data; Blender's `scripts/build-verity-model.py` bakes Verity's animation from it. The player retargeter adds knees, ankles and wrists only during the encounter, with armor following the joints and exact restoration afterward. Ordinary player rendering keeps its original mesh and draw calls.

## Soundtrack

The user supplied **Lord Verity - Master of Humanity (song).mp3**, identified as **Master of Humanity — Horror Skunx**. The exact 5,635,271-byte recording remains bundled at public/audio/verity/master-of-humanity.mp3. SHA-256 is **28434d112238d82cba160a3b231f26879a5ee4becaefd69746931eee7d0332ee**. No video or audio obtained for research is bundled in the game.

Soundtrack is the default and works offline through the gesture-unlocked Web Audio context. Pause → Summon Encounters → Music also offers Local MP3, optional YouTube and Off. Imported music stays on that device. The reconstructed timing is designed for the creator's recording.

## Save and multiplayer compatibility

Existing worlds, completed rewards, cooldowns and active visits remain compatible. An already active visit from an earlier release keeps its original **112 BPM / 256-note** scoring and saved progress until it ends; subsequent visits use the remaster. Save/reload resumes the current song position and completed-input cursor.

Use matching **2.27.0 / protocol 9** clients and relay. Main, other supplied models/textures, world generation, item/NPC statistics, save storage and Titan tuning remain preserved. The deployed mobile version stays unchanged. Windows editions retain their separate existing save profiles. Native Windows execution remains unverified on this Linux host; browser tests use software WebGL and touch emulation.
