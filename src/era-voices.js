export const ERA_VOICE_PROFILES = {
  era_dinosaur: [72, 0.9, 630, 0.24],
  era_ptera: [410, 0.65, 1800, 0.18],
  era_mammoth: [51, 1.1, 420, 0.15],
  era_robot: [1050, 0.5, 2200, 0.025],
};
export function eraVoiceSamples(type, rate, variant = 0, kind = "idle") {
  const spec = ERA_VOICE_PROFILES[type];
  if (!spec) return null;
  const robot = type === "era_robot",
    duration =
      spec[1] *
      (kind === "hurt"
        ? 0.65
        : kind === "death"
          ? 1.3
          : kind === "attack"
            ? 0.8
            : 1),
    a = new Float32Array(Math.ceil(rate * duration));
  let state = 3817 + variant * 187,
    phase = 0,
    noiseLow = 0;
  for (let i = 0; i < a.length; i++) {
    const t = i / rate,
      u = t / duration;
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    const n = (state >>> 0) / 2147483648 - 1;
    noiseLow += 0.18 * (n - noiseLow);
    const f =
      spec[0] *
      (1 + variant * 0.035) *
      (robot
        ? u < 0.3
          ? 1
          : u < 0.6
            ? 1.27
            : 0.87
        : 1 + Math.sin(u * Math.PI) * 0.15) *
      (kind === "hurt" ? 1.3 : kind === "death" ? 1 - u * 0.5 : 1);
    phase += (f * Math.PI * 2) / rate;
    const env = Math.sin(Math.PI * u) ** 2,
      gate = robot ? Math.sin(((u * 3) % 1) * Math.PI) ** 4 : 1;
    const body = robot
      ? Math.sin(phase) * 0.25
      : Math.sin(phase) * 0.22 +
        Math.sin(phase * 1.97) * 0.12 +
        Math.sin(phase * 3.03) * 0.055 +
        noiseLow * 0.3;
    a[i] = (body * gate + noiseLow * 0.015) * env * 0.72;
  }
  a[0] = a[a.length - 1] = 0;
  return a;
}
