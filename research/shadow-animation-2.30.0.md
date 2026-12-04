# Shadow animation / eyes — 2.30.0

## References actually inspected (2026-12-04)

Fetched with curl; reference downloads/contact sheets remain in `/tmp`, and none
of their content is shipped as a game asset.

| Source | What was inspected | What it supports / limits |
| --- | --- | --- |
| [SEGA Sonic Adventure 2 Battle manual scan](https://archive.org/details/sonic-adventure-2-battle-gcn-manual) ([readable PDF](https://archive.org/download/sonic-adventure-2-battle-gcn-manual/Sonic%20Adventure%202_%20Battle%20-%20GCN%20-%20Manual%20-%20Canada_text.pdf)) | Extracted manual text and visually inspected PDF page 8, printed pages 12–13, at 1600 px. SEGA primary document mirrored by Internet Archive. | Shared Sonic/Shadow homing attack while airborne, somersault for narrow gaps, rolling spin dash, and rail grinding with crouching/balance controls. The grinding screenshot is small and does not establish Shadow's exact joint angles. |
| [Archived SA2 Battle website videos](https://archive.org/details/sa2b_tgs_hi) ([trailer MP4](https://archive.org/download/sa2b_tgs_hi/sa2b_tgs_hi.mp4)) | Extracted a 3-second-interval contact sheet and a denser 13–17 second sheet. The archive identifies SEGA as creator and describes a dump from the archived 2002 website; that provenance was not independently verified. | Viewed Shadow's open white/red eyes, face and restrained hand gesture around 15–17 seconds. This brief scene is not evidence for a complete skating cycle. |
| [YoYo, White Jungle gameplay recording, 2006](https://archive.org/details/SA2B_white_jungle) ([MP4](https://archive.org/download/SA2B_white_jungle/SA2B_white_jungle.mp4)) | Downloaded the 141.236-second recording; **viewed extracted frames/contact sheets, not uninterrupted video playback**. Samples every 4 seconds, denser 10–15 and 28–31 second samples, and final 15 seconds. | Visible grounded movement, tucked glowing airborne attacks (notably about 28–31 seconds), extended vine traversal and the composed result stance/arms drawn in at about 126–129 seconds. This off-screen recording has heavy glare/blur. It cannot establish exact foot contact, landing timing, or detailed finger choreography. Vine traversal is not treated as rail-grind footage. |
| [SEGA Sonic Channel Shadow profile](https://sonic.sega.jp/SonicChannel/character/shadow.html) | Read fetched Japanese profile text only; did not view its character artwork. | Primary character context; not an animation timing source. |

The attempted guessed Steam manual filename returned 404; YouTube requests were
blocked (403). Those attempts are not cited as viewed evidence. The implemented
movement is an original SA2-inspired procedural approximation on the supplied
Generations-era rig, not extracted SA2 animation or a frame-exact recreation.
Skate duty cycle, landing spring, grind foot arrangement and transition times
are authored choices informed by the above action references.

## Supplied rig / eye diagnosis

`public/models/shadow/shadow.glb`: 9,803,056 bytes, 189 skin joints, 12 skinned
meshes/materials, 13 embedded PNG images, no animation clips or morph targets.
The real eye meshes use `chr_shadow_eyeR` / `chr_shadow_eyeL` and their original
shared eye map. The eyelids are skinned fur geometry, controlled by five upper
and five lower `EyelidBase_*` chains; `Mesh_Eyelid_vis` is an empty marker, not
a separate removable eyelid mesh.

The supplied default pose really closes the eyelids over both eyes. On the
cloned runtime rig, upper controls rotate locally around Z by −0.55 radians;
lower controls rotate +0.34. The corrected quaternions become the avatar's rest
pose, so every animation reset retains open eyes. No overlay eyes, hidden fur
meshes, altered skin weights, replacement maps or edits to the original GLB.
Material compatibility remains the existing in-memory adapter.

GLB SHA-256 before/after:
`9cf805c10e856166526c2f163a03b70b34cc93b8cb3c7e4a44f96bf832598357`.
The binary/image payload and embedded source module remain unchanged.

## Movement changes

- Fixed the rig hierarchy: the lower-leg controller is `Calf_*`, while `Knee_*`
  is a leaf marker. Two-bone IK now drives thigh → calf → foot. It retains limb
  lengths, a forward knee pole, source ankle direction and flat toe direction.
- Replaced the symmetric stepping sine with overlapping low glides (64% of a
  stride), outward pushing feet and a shorter lifted recovery. Cadence follows
  speed; the body shifts over the stride, arms trail and head counters torso lean.
- Jump/homing/somersault tuck knees and arms and curl the original finger chains.
  Homing aligns with its actual target flight vector. Descending jumps unroll
  near the floor; contact adds temporary compression. A render-owned action
  clock handles simulation transitions whose `actionAge` is not reset.
- Grinding uses a lowered tandem stance and balancing arms instead of stepping.
- Victory watches the boss with restrained crouch/breath through 4.5 seconds,
  then blends toward composed folded arms over 0.85 seconds. Source simulation
  freezes `time`, player height and invulnerability on the last hit: presentation
  therefore uses victory `age` to breathe/settle, turns toward the chamber center,
  and disables the frozen invulnerability blink. No simulation or save edits.
- The existing contact disc now has analytic radial alpha, no added texture,
  and expands/fades with height. This supplies a soft fallback at graphics 1.

Existing model scale (2.15 high), centering, spin pivot and source joint/mesh
transforms remain the basis of the pose. No official replacement models or
borrowed clips/textures were added.

## Validation / proof

`node --test tests/shadow-model.test.js tests/biolizard.test.js` — **24/24 pass**.
Tests use real GLB vertices/weights/bind matrices and joints, with test-local
texture-free materials for Node. They check persistent open lids, source-scene
immutability/shared geometry, transformed IK reach and limb lengths, stride
support/recovery, tuck, rail stance, landing recovery, delayed victory, frozen
victory visibility/settling, target orientation and frame-rate/no-drift behavior.
Existing Biolizard tests also check the GLB hash and exact preserved binary tail
through the legacy material adapter. Log: `/tmp/shadow-unit-proof.log`.

`node scripts/shadow-pose-check.mjs` loads the complete textured GLB in headless
Chromium/SwiftShader, graphics 1, without running embed/prebuild scripts. It
also renders eye-ID colors on the actual skinned eyes while all original
fur/eyelid surfaces still write depth. In the same 900×820 close-up:

| Pose | Visible left-eye pixels | Visible right-eye pixels |
| --- | ---: | ---: |
| Original closed eyelid rotations | 0 | 0 |
| Corrected real eyelid rotations | 20,219 | 20,205 |

No browser/page/GLSL errors. Proof: `/tmp/shadow-pose-proof/proof.json`,
`shadow-eyes-closed.png`, `shadow-eyes-open.png`; all are in that directory.
Also inspected full-body idle, skate, homing, grind, somersault and watch poses.
These are isolated turntable renders, not an arena playthrough. The last victory
visibility/settling/breath and folded-arm refinements were unit-checked after
the screenshots; rerun the check script for updated full-body victory captures.
The eye close-ups/occlusion counts apply to the final unchanged eye correction.
