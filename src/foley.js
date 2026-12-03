// Original material Foley with rounded contacts and independent action envelopes.
const MATERIALS = {
  wood: {
    pitch: 165,
    second: 2.3,
    body: 0.31,
    texture: 0.27,
    cutoff: 3400,
    decay: 25,
  },
  stone: {
    pitch: 105,
    second: 1.73,
    body: 0.22,
    texture: 0.42,
    cutoff: 3600,
    decay: 30,
  },
  grass: {
    pitch: 92,
    second: 2.1,
    body: 0.08,
    texture: 0.65,
    cutoff: 5200,
    decay: 21,
  },
  sand: {
    pitch: 80,
    second: 1.8,
    body: 0.06,
    texture: 0.72,
    cutoff: 4200,
    decay: 17,
  },
  glass: {
    pitch: 770,
    second: 2.76,
    body: 0.22,
    texture: 0.12,
    cutoff: 10000,
    decay: 11,
  },
  cloth: {
    pitch: 72,
    second: 1.6,
    body: 0.04,
    texture: 0.85,
    cutoff: 1900,
    decay: 22,
  },
  snow: {
    pitch: 86,
    second: 1.7,
    body: 0.05,
    texture: 0.75,
    cutoff: 3400,
    decay: 18,
  },
  metal: {
    pitch: 310,
    second: 2.41,
    body: 0.23,
    texture: 0.12,
    cutoff: 8500,
    decay: 14,
  },
  water: {
    pitch: 250,
    second: 1.4,
    body: 0.14,
    texture: 0.55,
    cutoff: 4400,
    decay: 10,
  },
};
const ACTIONS = {
  step: {
    duration: 0.22,
    attack: 0.009,
    decay: 1.45,
    pitch: 0.85,
    texture: 0.75,
  },
  land: { duration: 0.4, attack: 0.008, decay: 0.8, pitch: 0.64, texture: 0.9 },
  mine: {
    duration: 0.16,
    attack: 0.006,
    decay: 1.8,
    pitch: 1.08,
    texture: 0.55,
  },
  place: {
    duration: 0.24,
    attack: 0.006,
    decay: 1.35,
    pitch: 0.93,
    texture: 0.45,
  },
  break: { duration: 0.48, attack: 0.007, decay: 0.85, pitch: 1, texture: 1 },
};
export function foleySamples(family, rate, variant = 0, action = "break") {
  const material = MATERIALS[family] || MATERIALS.grass;
  const event = ACTIONS[action] || ACTIONS.break;
  const duration = event.duration + (family === "glass" ? 0.16 : 0);
  const data = new Float32Array(Math.ceil(duration * rate));
  let state =
    (Object.keys(MATERIALS).indexOf(family) + 1) * 41719 + (variant + 1) * 1777;
  let texture = 0,
    bodyNoise = 0,
    polished = 0;
  const coefficient =
    1 - Math.exp((-2 * Math.PI * Math.min(material.cutoff, rate * 0.3)) / rate);
  const bassCoefficient = 1 - Math.exp((-2 * Math.PI * 180) / rate);
  const polishCoefficient =
    1 -
    Math.exp(
      (-2 * Math.PI * Math.min(material.cutoff * 1.35, rate * 0.35)) / rate,
    );
  const pitch = material.pitch * event.pitch * (0.96 + variant * 0.027);
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    state = (Math.imul(state, 1664525) + 1013904223) | 0;
    const noise = (state >>> 0) / 2147483648 - 1;
    texture += coefficient * (noise - texture);
    bodyNoise += bassCoefficient * (noise - bodyNoise);
    const envelope = Math.exp(-t * material.decay * event.decay);
    const contact =
      Math.sin((Math.min(1, t / event.attack) * Math.PI) / 2) ** 2;
    const release =
      Math.sin(
        (Math.min(1, (data.length - 1 - i) / (rate * 0.04)) * Math.PI) / 2,
      ) ** 2;
    const resonance =
      Math.sin(2 * Math.PI * pitch * t) +
      Math.sin(2 * Math.PI * pitch * material.second * t) * 0.32;
    const friction = texture * (0.75 + 0.25 * Math.sin(t * (42 + variant * 3)));
    let value =
      (resonance * material.body +
        friction * material.texture * event.texture +
        bodyNoise * 0.35) *
      envelope;
    if (action === "break") {
      // Small, smoothly arriving fragments settle after the initial contact.
      for (const at of [0.043, 0.091, 0.155]) {
        const age = t - at - variant * 0.002;
        const fragment =
          Math.max(0, age) * 100 * Math.exp(-Math.max(0, age) * 70);
        value += texture * fragment * material.texture * 0.22;
      }
    }
    polished += polishCoefficient * (value - polished);
    data[i] = (polished * 0.7 + value * 0.3) * contact * release * 0.76;
  }
  return data;
}
export function createFoleyBank(context) {
  const bank = {};
  const rate = context.sampleRate;
  for (const family of Object.keys(MATERIALS)) {
    for (const action of Object.keys(ACTIONS)) {
      const key = `${action}:${family}`;
      Object.defineProperty(bank, key, {
        configurable: true,
        get() {
          const buffers = Array.from({ length: 4 }, (_, variant) => {
            const samples = foleySamples(family, rate, variant, action);
            const buffer = context.createBuffer(1, samples.length, rate);
            buffer.getChannelData(0).set(samples);
            return buffer;
          });
          Object.defineProperty(bank, key, { value: buffers });
          return buffers;
        },
      });
    }
    Object.defineProperty(bank, family, {
      enumerable: true,
      get: () => bank[`break:${family}`],
    });
  }
  return bank;
}
export function surfaceFamily(surface = "grass") {
  if (/snow|ice/.test(surface)) return "snow";
  if (/iron|gold|hellfire|anvil|metal/.test(surface) && !/ore/.test(surface))
    return "metal";
  if (/water/.test(surface)) return "water";
  if (/glass/.test(surface)) return "glass";
  if (/log|plank|chest|table|bed|door/.test(surface)) return "wood";
  if (/stone|ore|cobble|obsidian|basalt|furnace|brick|gravel/.test(surface))
    return "stone";
  if (/sand|path|dirt|farmland|terracotta/.test(surface)) return "sand";
  if (/wool/.test(surface)) return "cloth";
  return "grass";
}
