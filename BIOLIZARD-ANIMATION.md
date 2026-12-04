# Biolizard animation

The derivative keeps the supplied mesh, UVs, embedded source image bytes,
20-bone rig and six clips. The original GLB remains untouched. Breathing now
expands the torso with delayed neck/head/support movement. Chase uses a
four-beat crawl with a 76% authored stance, a short recovery lift and lowered
hips to keep the two-segment legs within reach. Exposed adds heavy breathing,
a slack jaw and support sway. Defeat retains its complete 6.5-second sequence
and holds the exact last sample.

## Runtime contract

`BiolizardActor.frame(s, dt)` samples session clocks; `dt` does not advance a
separate presentation clock. Entry blends last 0.22 seconds and are evaluated
from stage age. Returning to a checkpoint reproduces the same bone transforms.
The actor does not modify session state.

During Barrage or Gravity, optional `s.volley = { high, age, angle, ... }`
adds a jaw/neck/head anticipation pose over 0.72 seconds. High and low charges
have different head pitches. `angle` remains owned by the simulation/view;
the actor follows `s.bossYaw`.

`s.shot` counts launches. With a positive count, the youngest saved projectile
age drives a single 0.25-second recoil of the head, neck, jaw, torso and support.
A pulse ring is one projectile, so its `q.age` supplies that clock directly.
Recoil also works with older projectile records carrying an age. No extra
checkpoint fields or transient launch timer are required. Unlayered rotations
are restored before every mixer sample, preventing accumulation on paused frames.

The simulation/view own the expanding pulse rings, high-first slide / low-second
jump ordering, 1.8-second launch spacing, ring dimensions/speed and damage.
This animation change does not tune those mechanics.

## Rebuild and verify

```sh
blender --background --threads 2 --python scripts/rig-biolizard.py
node scripts/embed-biolizard.mjs
node --test tests/biolizard-animation.test.js tests/biolizard-presentation.test.js tests/biolizard-remaster.test.js
```

The embed updates the ignored runtime manifest from the same public GLB used by
main. `model-info.json` contains the current original/derivative SHA-256 values.
The animation tests verify both hashes and the embedded runtime payload.

Seven new CPU-only tests load the actual GLB through Three.js and exercise:

- Full charge progression, high/low pitch and repeated launch recoil.
- Repeated paused frames, different render rates and fresh checkpoint actors.
- Every loop seam, the exact 6.5-second defeat and held final pose.
- Exact original GLB/image bytes and normalized position/UV triangle corners.
- Foot-tip height through a full chase cycle: contact near y=0.35 for over 70%
  of samples, recovery reaching approximately y=0.67.
- Finite skinned bounds across every clip and charge/recoil extremes.

Foot contact is measured in actor space; it does not assert world-space foot
locking while encounter physics rotates the entire boss. Textures are stubbed
for CPU loading and separately checked byte-for-byte. No GPU render was run.

## Sampled bounds

Three.js CPU skinning at 24 samples/second, boss yaw zero, actor coordinates.
Charge/recoil also samples both heights during Barrage and Gravity.
Values are rounded to three decimals; these are visual bounds, not colliders.
The existing tail/soft geometry extends below the nominal root plane.

| Pose          | Minimum x, y, z         | Maximum x, y, z      |
| ------------- | ----------------------- | -------------------- |
| Idle          | -7.583, -1.268, -16.646 | 8.098, 9.014, 20.923 |
| Chase         | -8.082, -1.745, -16.789 | 8.688, 8.902, 20.896 |
| Barrage       | -7.583, -1.296, -16.646 | 8.098, 8.958, 20.945 |
| Exposed       | -7.583, -1.373, -16.684 | 8.098, 8.988, 20.977 |
| Hurt          | -7.583, -1.266, -16.639 | 8.098, 9.014, 21.174 |
| Defeat        | -8.018, -2.153, -16.747 | 8.098, 8.925, 21.033 |
| Charge/recoil | -7.583, -1.409, -16.516 | 8.098, 8.836, 21.013 |

Combined sampled envelope: **(-8.082, -2.153, -16.789) to
(8.688, 9.014, 21.174)**.
