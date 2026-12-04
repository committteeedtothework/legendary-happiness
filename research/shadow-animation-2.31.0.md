# Shadow skating / slide clearance — 2.31.0

## Reference inspection

Read `AGENTS.md` and `research/shadow-animation-2.30.0.md`. The previously
documented `/tmp` references were absent in this execution workspace, so the
[YoYo White Jungle recording](https://archive.org/details/SA2B_white_jungle)
was downloaded again from its [MP4](https://archive.org/download/SA2B_white_jungle/SA2B_white_jungle.mp4).
Viewed extracted contact sheets on 2026-12-04: every four seconds across the
recording, 10–15 seconds at six samples/second, and 16–20 plus 32–35 seconds at
eight samples/second. The 10–15 second sequence primarily shows traversal;
the later samples show grounded movement, low shoes, alternating outward
strokes and a compact upper body. Glare, off-screen capture and blur still
prevent exact joint-angle or foot-contact measurements. These are inspected
frames, not uninterrupted video playback. No claim of extracted or frame-exact
SA2 animation is made.

Reference proof retained outside the game:

- `/tmp/SA2B_white_jungle.mp4`
- `/tmp/shadow-reference-overview.jpg`
- `/tmp/shadow-reference-10-15.jpg`
- `/tmp/shadow-reference-skate-16-20.jpg`
- `/tmp/shadow-reference-skate-32-35.jpg`

## Authored movement

The skating cycle now has four explicit phases: plant (12%), loaded glide
(28%), outward/backward push (30%), and inward recovery (30%). Opposite legs
are half a cycle apart, leaving at least one shoe in contact throughout and
40% of the cycle with both down. Recovery rises at most 0.10 game units, down
from 0.17. There is no running flight phase or high knee pickup. The supporting
shoe stays at its rest ankle/sole height; yawing the shoe now preserves its
sole pitch instead of lifting the toe as it turns outward.

Support loads move the body up to 0.11 units toward the gliding skate. A deeper
hip position keeps the real short thigh/calf rig flexed, with a small loading
compression instead of a running bounce. Cadence is about 1.20 full cycles/sec
at speed 12 and 1.50 at speed 19. The pushing leg drives its own arm forward
while the arm over the opposite loaded skate trails, with bent elbows and a
compact stroke. This replaces the nearly symmetric rearward arms. Smoothed
signed yaw velocity adds inward hip/torso lean; the head counters the lean.
Angle wrapping and straight-line release are tested.

After entry blending, continuous foot trajectories are followed directly so
the shoe reaches the floor at touchdown rather than hovering due to damping.
The existing real-calf IK, source bone lengths, open-eye correction, airborne
tuck, rail stance and delayed composed victory remain in use.

## Slide clearance

Main's high pulse has physical center 3.05 and radius 1.9: its lowest surface
is 1.15 units above the floor. The old slide's continuously rotating head and
quills could reach roughly 1.93 units, making the visual clearance misleading.

Sliding now holds a low forward somersault tuck: knees/arms close to the body,
head folded toward the chest and actor curl held at 1.1 radians. The pose is
applied on the first slide frame because the simulation grants the low capsule
immediately. Landing compression does not push this pose through the floor.
Exiting uses the existing joint/foot/body filters to unfold. It does not
continuously cartwheel into a standing-height silhouette.

Both Node and the textured browser parse measured every transformed skinned
vertex, including shoes, hands and quills: minimum Y **0.0249008**, maximum Y
**1.0920557**. Entry from idle/skate/jump/grind and sustained sliding meet
0 ≤ Y ≤ 1.1, including landing compression. No model or mesh scaling is added.
The rendered height is larger than the physics capsule's 0.64, but still below
the high pulse's 1.15 floor clearance.

## Validation and proof

`node --test tests/shadow-model.test.js` — **12/12 pass**. Tests use the actual
GLB vertices, skin weights, bind matrices and joints. New checks cover phase
continuity, continuous support, low recovery, actual sole height, reachable IK,
weight over a flexed supporting knee, opposing hand motion, signed/wrapped
turns, and full-mesh slide clearance from its first frame. Existing source
immutability, geometry sharing, eye correction, attack/rail/victory and cadence
checks also pass. Final combined run with `tests/biolizard.test.js` — **27/27
pass**, logged in `/tmp/shadow-unit-2.31.0.log`.

After main released its isolated shader probe's GPU window:

- `node scripts/shadow-pose-check.mjs /tmp/shadow-pose-proof-2.31.0` passed.
  Viewed the textured skate and slide images. `proof.json` reports no browser
  errors and unchanged visible eye counts: closed 0/0, corrected 20,219/20,205.
- A temporary extension of that same harness, `/tmp/shadow-cycle-proof.mjs`,
  captured a full 32-frame cycle from the rear three-quarter view, plus a side
  slide and the standard idle/jump/homing/grind/victory poses. Its browser
  vertex bounds reproduce the clearance above; zero browser/GLSL errors.
  Viewed `/tmp/shadow-cycle-proof-2.31.0/skate-contact-sheet.jpg` and
  `shadow-slide-clearance.png`. The cycle shows a stable support shoe, an
  outward/backward pushing shoe, inward recovery and alternating arm drive.
  Individual frames are `skate-cycle-00.png` through `skate-cycle-31.png`;
  `skate-cycle.mp4` encodes those frames at the simulated cadence. These are
  isolated textured renders, not an arena playthrough.
- Logs: `/tmp/shadow-render-2.31.0.log` and
  `/tmp/shadow-cycle-render-2.31.0.log`; both directories contain `proof.json`.
  GPU work finished and main was notified before its timed encounter run.

Only the assigned Shadow source/test/research files were edited. Original GLB,
embedded model data, eye correction, geometry and music are unchanged. The
source SHA-256 remains
`9cf805c10e856166526c2f163a03b70b34cc93b8cb3c7e4a44f96bf832598357`.
No simulation/projectile/boss-rig edits, commits or branch/version changes.
