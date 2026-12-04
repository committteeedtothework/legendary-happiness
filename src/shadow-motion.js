// Original procedural choreography informed by SA2 references; no borrowed clips.
const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
export const shadowEase = (n) => (n = clamp(n)) * n * (3 - 2 * n);

// Plant under the body, carry weight on a forward-facing skate, then push out
// and back. Only the short inward recovery lifts the shoe. Both skates remain
// down during the weight transfer; there is no running flight phase.
export function shadowSkateStroke(cycle, speed) {
  const t = ((cycle % 1) + 1) % 1,
    skating = shadowEase(speed / 12),
    stride = 0.35 + 0.65 * skating;
  let phase,
    outward,
    z,
    load,
    lift = 0,
    toeOut,
    drive;
  if (t < 0.12) {
    phase = "plant";
    const u = shadowEase(t / 0.12);
    outward = 0.01 * u;
    z = 0.16 - 0.04 * u;
    load = u;
    toeOut = 0.06;
    drive = -0.85;
  } else if (t < 0.4) {
    phase = "glide";
    const u = shadowEase((t - 0.12) / 0.28);
    outward = 0.01 + 0.035 * u;
    z = 0.12 - 0.14 * u;
    load = 1;
    toeOut = 0.06 + 0.06 * u;
    drive = -0.85 + 0.85 * u;
  } else if (t < 0.7) {
    phase = "push";
    const u = shadowEase((t - 0.4) / 0.3);
    outward = 0.045 + 0.22 * u;
    z = -0.02 - 0.22 * u;
    load = 1 - u;
    toeOut = 0.12 + 0.34 * u;
    drive = u;
  } else {
    phase = "recover";
    const u = (t - 0.7) / 0.3,
      back = shadowEase(u);
    outward = 0.265 * (1 - back);
    z = -0.24 + 0.4 * back;
    load = 0;
    // Bring the skate inward before setting it down. Keep the recovery close
    // to the floor, rather than lifting a knee into a running step.
    lift = Math.sin(Math.PI * u) ** 2 * (0.055 + 0.045 * skating);
    toeOut = 0.46 - 0.4 * back;
    drive = 1 - 1.85 * back;
  }
  return {
    phase,
    outward: outward * stride,
    lift,
    z: z * stride,
    toeOut: toeOut * skating,
    load,
    drive,
    glide: t < 0.7,
  };
}

export function shadowMotion(s, cycle, actionTime, landing = 0, turn = 0) {
  const speed = s.player.speed || 0,
    action = s.action;
  const victory = s.stage === "victory";
  const triumph = victory ? shadowEase(((s.age || 0) - 4.5) / 0.85) : 0;
  const run = action === "skate" && !victory;
  const grind = action === "grind" && !victory;
  const slide = action === "slide" && !victory;
  const homing = action === "homing" && !victory;
  const jump = action === "jump" && !victory;
  const left = shadowSkateStroke(cycle, speed),
    right = shadowSkateStroke(cycle + 0.5, speed),
    weight = (left.load - right.load) / Math.max(0.001, left.load + right.load),
    bank = run || grind ? clamp(turn, -1, 1) * clamp(speed / 12) : 0;
  // Release the tuck on descent so feet are ready for contact. Homing retains it.
  const landingPrep =
    jump && (s.player.vy || 0) < 0 ? shadowEase((s.player.y || 0) / 0.9) : 1;
  const curl = homing
    ? 1
    : jump
      ? (0.3 + 0.7 * shadowEase(((s.player.vy || 0) + 4) / 7)) * landingPrep
      : slide
        ? 0.9
        : 0;
  const breath =
    Math.sin(((s.time || 0) + (victory ? s.age || 0 : 0)) * 2.6) * 0.008;
  const lean = run
    ? 0.28 + clamp(speed / 19) * 0.35
    : grind
      ? 0.28
      : curl
        ? 0.5 * curl
        : victory
          ? 0.13 * (1 - triumph)
          : 0.025;
  const dip = slide
    ? -0.29
    : grind
      ? -0.18
      : run
        ? -0.19 -
          shadowEase(speed / 12) * 0.04 -
          Math.max(left.load, right.load) * 0.02
        : victory
          ? -0.08 * (1 - triumph) + breath
          : breath;
  return {
    run,
    grind,
    slide,
    jump,
    homing,
    curl,
    triumph,
    bank,
    dip: dip - (slide ? 0 : landing * 0.18),
    lean: lean + (slide ? 0 : landing * 0.22),
    sway: run ? weight * 0.11 : grind ? Math.sin(actionTime * 5) * 0.02 : 0,
    // A compact somersault/jump, never the old straight-limbed homing cartwheel.
    roll: homing
      ? -actionTime * 30
      : jump
        ? Math.atan2(Math.sin(-actionTime * 19), Math.cos(-actionTime * 19)) *
          landingPrep
        : slide
          ? // Hold the low somersault tuck beneath high shots. Continuous full
            // rotations alternately stood the long head/quills above clearance.
            1.1
          : 0,
  };
}
