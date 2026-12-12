import { PSYCHIC_MOVE_ART } from "./psychic-data.js";
import { psychicTransformLength } from "./psychic-state.js";

// Read by both cameras. The two arm triples give shoulder reach, elbow bend and spread.
const pose = (left, right, pitch, roll, step, beat, twoHands = false) => ({
  arms: [left, right],
  pitch,
  roll,
  step,
  beat,
  twoHands,
});
export const psychicPerformances = {
  mob: pose(
    [-0.94, -0.65, -0.38],
    [-1.49, -0.35, -0.34],
    -0.04,
    0.02,
    0.11,
    0.52,
    true,
  ),
  teru: pose(
    [-0.37, -0.93, -0.76],
    [-1.45, -0.1, -0.84],
    0.13,
    -0.26,
    0.38,
    0.3,
  ),
  ritsu: pose(
    [-1.2, -1.1, -0.34],
    [-1.18, -0.94, -0.33],
    0.23,
    0.03,
    0.07,
    0.64,
    true,
  ),
  sho: pose([0.5, -0.49, -0.38], [-1.58, -0.28, -0.27], 0.44, -0.16, 0.6, 0.22),
  toichiro: pose(
    [-1.67, -0.56, -0.77],
    [-1.47, -0.2, -0.73],
    0.36,
    0.15,
    0.42,
    0.48,
    true,
  ),
  serizawa: pose(
    [-1.42, -1.03, -0.46],
    [-0.9, -1.17, -0.14],
    0.08,
    0.26,
    0.24,
    0.61,
    true,
  ),
  dimple: pose(
    [-1.14, -0.04, -0.95],
    [-1.25, -0.12, -0.96],
    -0.26,
    0.19,
    0.34,
    0.37,
    true,
  ),
  reigen: pose(
    [-0.72, -1.28, -0.48],
    [-1.1, -0.31, -0.62],
    0.28,
    -0.39,
    0.33,
    0.29,
  ),
};

const signature = {
  grip: pose(
    [-1.25, -0.7, -0.75],
    [-1.7, -0.38, -0.62],
    -0.12,
    0.08,
    0.1,
    0.57,
    true,
  ),
  repulse: pose(
    [-1.52, -0.1, -0.71],
    [-1.52, -0.1, -0.71],
    0.27,
    0,
    0.32,
    0.47,
    true,
  ),
  airWhip: pose(
    [-0.51, -0.57, -0.92],
    [-1.64, -0.2, -0.71],
    0.17,
    -0.34,
    0.49,
    0.36,
  ),
  airStep: pose(
    [0.45, -0.27, -0.79],
    [-0.46, -0.14, -0.97],
    0.48,
    0.37,
    0.67,
    0.2,
  ),
  pin: pose([-0.63, -1.33, -0.42], [-1.61, -0.25, -0.2], 0.14, 0.02, 0.12, 0.6),
  pinField: pose(
    [-1.39, -0.48, -0.59],
    [-1.39, -0.48, -0.59],
    0.2,
    0,
    0.16,
    0.65,
    true,
  ),
  crush: pose(
    [-1.04, -1.4, -0.26],
    [-1.04, -1.4, -0.26],
    0.32,
    0.04,
    0.1,
    0.43,
    true,
  ),
  bend: pose(
    [0.28, -0.69, -0.21],
    [-0.58, -0.99, -0.27],
    0.29,
    0.25,
    0.47,
    0.69,
  ),
  burstDash: pose(
    [0.74, -0.66, -0.27],
    [-1.77, -0.16, -0.23],
    0.63,
    -0.16,
    0.74,
    0.19,
  ),
  backdraft: pose(
    [-1.59, -0.2, -0.91],
    [-1.44, -0.21, -0.93],
    0.18,
    -0.15,
    0.37,
    0.29,
    true,
  ),
  output: pose(
    [-1.34, -0.94, -0.46],
    [-1.77, -0.1, -0.37],
    0.45,
    0.2,
    0.48,
    0.46,
    true,
  ),
  release: pose(
    [-2.05, -0.07, -0.93],
    [-2.05, -0.07, -0.93],
    -0.16,
    0,
    0.57,
    0.51,
    true,
  ),
  redGuard: pose(
    [-1.17, -1.21, -0.65],
    [-1.3, -1.01, -0.63],
    0.29,
    0.12,
    0.27,
    0.33,
    true,
  ),
  umbrella: pose(
    [-2, -1.07, -0.34],
    [-0.62, -1.13, -0.28],
    -0.13,
    0.19,
    0.24,
    0.66,
    true,
  ),
  umbrellaBash: pose(
    [-1.65, -0.31, -1.03],
    [0.5, -0.49, -0.61],
    0.37,
    0.43,
    0.38,
    0.34,
  ),
  businessCard: pose(
    [-0.29, -1.07, -0.17],
    [-1.69, -0.06, -0.17],
    0.18,
    -0.28,
    0.27,
    0.31,
  ),
  canopyBurst: pose(
    [-2.16, -0.27, -0.76],
    [-1.52, -0.39, -0.61],
    -0.23,
    0.13,
    0.46,
    0.49,
    true,
  ),
  possess: pose(
    [-1.37, -0.13, -0.83],
    [-1.81, -0.15, -0.38],
    -0.24,
    0.32,
    0.37,
    0.54,
    true,
  ),
  spiritBeam: pose(
    [-1.61, -0.24, -0.35],
    [-1.61, -0.24, -0.35],
    0.19,
    0,
    0.24,
    0.47,
    true,
  ),
  spiritCommand: pose(
    [0.32, -0.69, -0.34],
    [-1.74, -0.08, -0.52],
    -0.25,
    0.33,
    0.31,
    0.4,
  ),
  spiritLink: pose(
    [-1.38, -0.59, -0.37],
    [-1.25, -0.29, -0.37],
    -0.24,
    0.15,
    0.16,
    0.62,
    true,
  ),
  salt: pose(
    [-0.35, -1.04, -0.52],
    [-1.57, -0.15, -0.81],
    0.31,
    -0.3,
    0.29,
    0.31,
  ),
  rush: pose(
    [-0.61, -1.26, -0.35],
    [-1.65, -0.24, -0.32],
    0.52,
    -0.2,
    0.61,
    0.26,
  ),
  surprise: pose(
    [-1.77, -0.72, -0.46],
    [-0.69, -1.12, -0.28],
    0.3,
    0.46,
    0.44,
    0.32,
    true,
  ),
  distract: pose(
    [-1.65, -0.88, -0.91],
    [-1.71, -0.4, -0.97],
    -0.31,
    -0.16,
    0.23,
    0.58,
    true,
  ),
  dodge: pose(
    [-1.26, -1.17, -0.71],
    [-1.13, -0.95, -0.55],
    -0.48,
    0.24,
    0.39,
    0.23,
    true,
  ),
  consult: pose(
    [-1.28, -0.8, -0.21],
    [-1.28, -0.8, -0.21],
    0.29,
    0,
    0.17,
    0.64,
    true,
  ),
};

const awakenings = {
  hundred: pose(
    [-1.85, -0.46, -0.91],
    [-1.85, -0.46, -0.91],
    -0.34,
    -0.07,
    0.42,
    0.55,
    true,
  ),
  unknown: pose(
    [-0.82, -0.06, -0.93],
    [-1.81, -0.14, -0.83],
    -0.19,
    -0.31,
    0.59,
    0.37,
    true,
  ),
  borrowed: pose(
    [-1.84, -1.18, -0.76],
    [-1.07, -0.8, -0.61],
    -0.13,
    0.24,
    0.35,
    0.43,
    true,
  ),
  overload: pose(
    [-2.02, -0.29, -0.83],
    [-2.02, -0.29, -0.83],
    -0.42,
    0.12,
    0.4,
    0.34,
    true,
  ),
};

export function psychicCastPose(state) {
  if (!state) return null;
  const guard = state.guard > 0;
  const move = state.chargingMove || (state.gesture > 0 ? state.move : null);
  const family = PSYCHIC_MOVE_ART[move]?.[2];
  const fallback =
    psychicPerformances[state.discipline] || psychicPerformances.mob;
  const birth =
    state.active &&
    (psychicTransformLength[state.active.kind] - state.active.ticks) / 26;
  const awakening =
    !move && birth >= 0 && birth < 1 && awakenings[state.active?.kind];
  const form =
    awakening ||
    signature[
      move || (guard ? (state.redGuard ? "redGuard" : "umbrella") : null)
    ] ||
    fallback;
  const progress = 1 - (state.gesture || 0) / 16;
  const peak =
    progress < form.beat
      ? progress / form.beat
      : (1 - progress) / (1 - form.beat);
  const weight = Math.max(
    Math.sin(Math.PI * 0.5 * peak),
    (0.25 * (state.gesture || 0)) / 16,
    state.chargingMove ? 0.21 + (0.56 * (state.charge || 0)) / 28 : 0,
    guard ? 0.51 : 0,
    awakening ? Math.sin(birth * Math.PI) : 0,
  );
  if (!weight) return null;
  const familySpread =
    family === "bind"
      ? 0.28
      : family === "motion"
        ? -0.22
        : family === "sense"
          ? -0.31
          : 0;
  return {
    arms: form.arms,
    weight,
    lean: form.pitch,
    roll: form.roll + familySpread * 0.25,
    step: form.step,
    wrist: familySpread,
    twoHanded: form.twoHands,
  };
}
