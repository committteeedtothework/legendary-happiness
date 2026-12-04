// Original procedural choreography informed by SA2 references; no borrowed clips.
const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
export const shadowEase = (n) => (n = clamp(n)) * n * (3 - 2 * n);

// Long, low pushing stroke followed by a shorter lifted recovery. Opposite feet
// overlap their glide; this deliberately differs from a sinusoidal running gait.
export function shadowSkateStroke(cycle, speed) {
  const t = ((cycle % 1) + 1) % 1,
    glide = t < 0.64;
  const u = glide ? t / 0.64 : (t - 0.64) / 0.36;
  const skating = shadowEase((speed - 3) / 6);
  const z = glide ? 0.18 - 0.43 * shadowEase(u) : -0.25 + 0.43 * shadowEase(u);
  return {
    outward:
      skating *
      (glide ? 0.02 + 0.19 * shadowEase(u) : 0.21 * (1 - shadowEase(u))),
    lift: glide ? 0 : Math.sin(Math.PI * u) ** 2 * (0.13 + skating * 0.04),
    z: z * (0.5 + 0.5 * skating),
    toeOut: skating * (glide ? 0.12 + 0.25 * Math.sin(Math.PI * u) : 0.08),
    glide,
  };
}

export function shadowMotion(s, cycle, actionTime, landing = 0) {
  const speed = s.player.speed || 0,
    action = s.action;
  const victory = s.stage === "victory";
  const triumph = victory ? shadowEase(((s.age || 0) - 4.5) / 0.85) : 0;
  const run = action === "skate" && !victory;
  const grind = action === "grind" && !victory;
  const slide = action === "slide" && !victory;
  const homing = action === "homing" && !victory;
  const jump = action === "jump" && !victory;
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
        ? -0.13 + Math.cos(cycle * Math.PI * 4) * 0.014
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
    dip: dip - landing * 0.18,
    lean: lean + landing * 0.22,
    sway: run
      ? Math.sin(cycle * Math.PI * 2) * 0.045
      : grind
        ? Math.sin(actionTime * 5) * 0.02
        : 0,
    // A compact somersault/jump, never the old straight-limbed homing cartwheel.
    roll: homing
      ? -actionTime * 30
      : jump
        ? Math.atan2(Math.sin(-actionTime * 19), Math.cos(-actionTime * 19)) *
          landingPrep
        : slide
          ? -actionTime * 16
          : 0,
  };
}
