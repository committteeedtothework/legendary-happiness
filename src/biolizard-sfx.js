// Original procedural sound design. No recordings, fetches, music or global audio state.
const TAU = Math.PI * 2;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const finite = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);
const cache = new WeakMap();
const DURATIONS = Object.freeze({
  ring: 0.42,
  "ring-loss": 0.78,
  jump: 0.28,
  spin: 0.36,
  homing: 0.32,
  grind: 0.3,
  impact: 0.36,
  damage: 0.82,
  "boss-hit": 0.85,
  roar: 1.35,
  shot: 0.46,
  egg: 0.32,
  launch: 0.38,
  "boss-defeat": 1.5,
  "collapse-impact": 1.35,
  "machine-stop": 1.35,
  "rift-close": 1.5,
  "rift-charge": 1.1,
  charge: 0.72,
});

function envelope(t, duration, attack = 0.004, decay = 5) {
  if (t <= 0 || t >= duration) return 0;
  return (
    Math.min(1, t / attack) *
    Math.exp((-decay * t) / duration) *
    Math.min(1, (duration - t) / Math.min(0.035, duration / 4))
  );
}

function synthesize(ctx, name, variant) {
  const rate = ctx.sampleRate,
    duration = DURATIONS[name];
  const buffer = ctx.createBuffer(1, Math.ceil(rate * duration), rate);
  const data = buffer.getChannelData(0);
  let seed = 0x72a9f31 ^ (variant * 16807);
  for (const c of name) seed = (Math.imul(seed, 31) + c.charCodeAt(0)) | 0;
  const random = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 2147483648 - 1;
  };
  const tune = 1 + (variant - 0.5) * 0.009;
  function tone(
    f,
    end,
    amp,
    start = 0,
    length = duration - start,
    attack = 0.004,
    decay = 5,
    rough = 0,
    flutter = 0,
  ) {
    f *= tune;
    end *= tune;
    const k = Math.log(end / f) / length;
    for (
      let i = Math.ceil(start * rate);
      i < Math.min(data.length, (start + length) * rate);
      i++
    ) {
      const t = i / rate - start;
      const phase =
        TAU * (Math.abs(k) < 1e-8 ? f * t : (f * Math.expm1(k * t)) / k);
      const p = phase + rough * Math.sin(phase * 1.47);
      const wave = Math.sin(p) + rough * 0.23 * Math.sin(p * 2.03);
      data[i] +=
        amp *
        wave *
        envelope(t, length, attack, decay) *
        (1 - flutter * 0.5 + flutter * 0.5 * Math.sin(TAU * 31 * t));
    }
  }
  function noise(
    amp,
    cutoff,
    start = 0,
    length = duration - start,
    attack = 0.003,
    decay = 6,
    grit = 0,
  ) {
    let low = 0,
      bass = 0;
    const a = 1 - Math.exp((-TAU * Math.min(cutoff, rate * 0.4)) / rate);
    const b = 1 - Math.exp((-TAU * 90) / rate);
    for (
      let i = Math.ceil(start * rate);
      i < Math.min(data.length, (start + length) * rate);
      i++
    ) {
      const t = i / rate - start;
      low += a * (random() - low);
      bass += b * (low - bass);
      data[i] +=
        amp *
        (low - bass) *
        envelope(t, length, attack, decay) *
        (1 - grit * 0.5 + grit * 0.5 * Math.cos(TAU * 47 * t));
    }
  }
  const chime = (start, f, amp, length) => {
    tone(f, f * 0.997, amp, start, length, 0.002, 5);
    tone(f * 2.73, f * 2.72, amp * 0.35, start, length * 0.55, 0.0015, 7);
  };
  const scatter = () => {
    for (let n = 0; n < 7; n++)
      chime(
        0.035 + n * 0.056,
        2020 * Math.pow(0.85, n),
        0.24 / (1 + n * 0.2),
        0.3,
      );
  };
  const hit = (heavy = false) => {
    tone(
      heavy ? 102 : 165,
      heavy ? 29 : 62,
      0.65,
      0,
      heavy ? 0.65 : 0.27,
      0.003,
      6,
      0.18,
    );
    noise(0.9, 5300, 0, 0.09, 0.002, 8);
    noise(0.4, 1350, 0.012, heavy ? 0.65 : 0.24, 0.004, 6);
    tone(870, 260, 0.18, 0.005, 0.12, 0.002, 8, 0.5);
  };
  const roar = (falling = false) => {
    tone(
      falling ? 105 : 63,
      falling ? 33 : 89,
      0.5,
      0,
      duration,
      0.065,
      1.8,
      1.8,
      0.55,
    );
    tone(
      185,
      falling ? 71 : 238,
      0.3,
      0.025,
      duration - 0.05,
      0.07,
      2,
      1.2,
      0.7,
    );
    tone(610, 320, 0.12, 0.04, duration - 0.04, 0.09, 3, 0.4);
    noise(0.8, 1750, 0, duration, 0.09, 2.8, 0.9);
  };
  switch (name) {
    case "ring":
      chime(0, 1480, 0.55, 0.4);
      chime(0.038, 2220, 0.42, 0.36);
      noise(0.1, 7200, 0, 0.025);
      break;
    case "ring-loss":
      scatter();
      break;
    case "jump":
      tone(235, 790, 0.48, 0, 0.23, 0.003, 3, 0.2);
      tone(470, 1350, 0.16, 0.015, 0.18);
      noise(0.3, 3200, 0, 0.1);
      break;
    case "spin":
    case "homing":
      tone(
        name === "spin" ? 190 : 940,
        name === "spin" ? 650 : 180,
        0.46,
        0,
        duration,
        0.003,
        4,
        0.7,
        0.65,
      );
      tone(430, 120, 0.22, 0.02, duration - 0.02, 0.004, 5, 0.3);
      noise(0.65, 5700, 0, duration, 0.006, 5, 0.5);
      break;
    case "grind":
      noise(0.9, 7100, 0, 0.25);
      tone(1820, 940, 0.25, 0, 0.22, 0.003, 7, 0.6);
      tone(165, 120, 0.32, 0, 0.2);
      break;
    case "damage":
      hit();
      scatter();
      break;
    case "impact":
      hit();
      break;
    case "boss-hit":
      hit(true);
      tone(290, 54, 0.3, 0.04, 0.78, 0.014, 4, 0.65);
      noise(0.35, 2400, 0.05, 0.75);
      break;
    case "roar":
      roar();
      break;
    case "shot":
      tone(620, 64, 0.55, 0, 0.42, 0.006, 4, 1.4);
      tone(1580, 220, 0.2, 0.008, 0.25, 0.004, 6, 0.4);
      noise(0.75, 4200, 0, 0.32, 0.005, 6);
      break;
    case "egg":
      tone(460, 1460, 0.44, 0, 0.26, 0.002, 5, 0.35);
      chime(0.023, 2370, 0.24, 0.27);
      noise(0.4, 4600, 0, 0.075);
      break;
    case "launch":
      tone(310, 1080, 0.45, 0, 0.32, 0.006, 3, 0.3);
      noise(0.65, 3700, 0, 0.36, 0.009, 5);
      break;
    case "boss-defeat":
      roar(true);
      tone(390, 47, 0.26, 0, 1.48, 0.05, 2, 1.4);
      break;
    case "collapse-impact":
      hit(true);
      noise(0.8, 2400, 0.045, 1.25, 0.015, 5, 0.2);
      tone(58, 27, 0.55, 0.025, 1.3, 0.008, 4);
      for (let n = 0; n < 4; n++)
        noise(0.26 / (1 + n), 3500, 0.16 + n * 0.13, 0.35);
      break;
    case "machine-stop":
      tone(510, 28, 0.48, 0, 1.3, 0.015, 1.8, 0.65, 0.7);
      tone(1170, 53, 0.2, 0, 1.23, 0.012, 2.8, 0.45);
      noise(0.6, 1350, 0, 1.34, 0.02, 3, 0.8);
      noise(0.6, 5200, 1.08, 0.16);
      break;
    case "charge":
    case "rift-charge":
      tone(
        95,
        name === "charge" ? 720 : 1080,
        0.42,
        0,
        duration,
        0.1,
        0.8,
        0.65,
      );
      tone(230, 1600, 0.16, 0.02, duration - 0.04, 0.09, 1.1, 0.6);
      noise(0.35, 3000, 0.01, duration - 0.02, 0.12, 1.3, 0.35);
      break;
    case "rift-close":
      tone(145, 27, 0.7, 0, 1.4, 0.003, 4, 0.3);
      tone(58, 29, 0.35, 0.02, 1.4, 0.008, 3);
      noise(0.9, 5800, 0, 1.2, 0.002, 5);
      for (let n = 0; n < 8; n++)
        chime(0.035 + n * 0.075, 1850 + n * 237, 0.13, 0.85);
      break;
  }
  // Small original early reflections, not a long reverb: preserve the next cue.
  const dry = data.slice();
  for (const [delay, level] of [
    [0.029, 0.12],
    [0.053, 0.065],
  ]) {
    const offset = Math.round(rate * delay);
    for (let i = offset; i < data.length; i++)
      data[i] += dry[i - offset] * level;
  }
  // Remove DC/inaudible sub-bass, then guarantee silent endpoints and headroom.
  let previous = 0,
    hp = 0,
    peak = 0;
  const pole = Math.exp((-TAU * 24) / rate);
  for (let i = 0; i < data.length; i++) {
    const sample = data[i];
    hp = pole * (hp + sample - previous);
    previous = sample;
    data[i] =
      hp *
      Math.min(
        1,
        i / (rate * 0.0015),
        (data.length - 1 - i) /
          (rate * (name === "charge" || name === "rift-charge" ? 0.09 : 0.018)),
      );
    peak = Math.max(peak, Math.abs(data[i]));
  }
  const scale = peak ? 0.76 / peak : 1;
  for (let i = 0; i < data.length; i++) data[i] *= scale;
  return buffer;
}

function movementBuffer(ctx, kind) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Integer-cycle partials provide a genuinely periodic tile at every sample rate.
  function partial(f, amplitude, phase = 0) {
    // Complex rotation avoids millions of trigonometric calls during preparation.
    const step = (TAU * f) / ctx.sampleRate,
      a = Math.cos(step),
      b = Math.sin(step);
    let real = Math.cos(phase),
      imaginary = Math.sin(phase);
    for (let i = 0; i < data.length; i++) {
      data[i] += amplitude * imaginary;
      const next = imaginary * a + real * b;
      real = real * a - imaginary * b;
      imaginary = next;
    }
  }
  const base = kind === "rumble" ? 39 : kind === "rail" ? 143 : 112;
  partial(base, 0.3);
  partial(base * 2 + 3, 0.12);
  for (let p = 1; p <= 32; p++) {
    const f =
      kind === "rumble"
        ? 93 + p * 13
        : kind === "rail"
          ? 653 + p * 173
          : 510 + p * 97;
    if (f < ctx.sampleRate * 0.42)
      partial(f, 0.035 / Math.sqrt(p), p * p * 1.713);
  }
  for (let i = 0; i < data.length; i++) {
    const t = i / ctx.sampleRate;
    const pulse =
      kind === "skate"
        ? 0.72 + 0.28 * Math.cos(TAU * 3 * t)
        : kind === "rail"
          ? 0.86 + 0.14 * Math.sin(TAU * 29 * t)
          : 0.8 + 0.2 * Math.sin(TAU * 7 * t);
    data[i] *= pulse;
  }
  return buffer;
}

export function createBiolizardSfxBank(context) {
  if (cache.has(context)) return cache.get(context);
  const bank = {};
  for (const name of Object.keys(DURATIONS))
    bank[name] = [synthesize(context, name, 0), synthesize(context, name, 1)];
  bank.skateLoop = movementBuffer(context, "skate");
  bank.railLoop = movementBuffer(context, "rail");
  bank.rumbleLoop = movementBuffer(context, "rumble");
  cache.set(context, bank);
  return bank;
}

const ALIASES = Object.freeze({
  "ring-pickup": "ring",
  "ring-scatter": "ring-loss",
  "spin-dash": "spin",
  "rail-grind": "grind",
  "energy-shot": "shot",
  "biolizard-roar": "roar",
  land: "impact",
});

export class BiolizardSfx {
  // Explicit output owns effectsVolume/master. Optional settings owns ONLY effectsVolume.
  // Game form is lazy so constructing before the existing audio unlock is safe.
  constructor(contextOrGame, output, settings) {
    if (contextOrGame?.audio) this.game = contextOrGame;
    else {
      this.context = contextOrGame;
      this.output = output;
      this.settings = settings;
    }
    this.voices = new Set();
    this.loops = new Map();
    this.last = new Map();
    this.variation = 0;
    this.disposed = false;
  }
  prepare(context = this.context, output = this.output) {
    if (this.disposed) return false;
    // Binding is stable once routing exists; create another instance to replace it.
    if (!this.game) {
      if (this.bus && (context !== this.context || output !== this.output))
        return false;
      this.context = context;
      this.output = output;
    }
    return this.ready();
  }
  ready() {
    if (this.disposed) return false;
    if (this.game) {
      this.context = this.game.audio.context;
      this.output = this.game.audio.master;
      this.settings = this.game.settings;
    }
    const ctx = this.context;
    if (!ctx || !this.output || ctx.state === "closed") return false;
    if (!this.bus) {
      this.bank = createBiolizardSfxBank(ctx);
      this.bus = ctx.createGain();
      // A smooth bounded transfer protects the SFX bus even under pathological overlap.
      this.limiter = ctx.createWaveShaper();
      const curve = new Float32Array(8193);
      for (let i = 0; i < curve.length; i++)
        curve[i] = 0.84 * Math.tanh((i / 4096 - 1) * 1.2);
      this.limiter.curve = curve;
      this.limiter.connect(this.bus);
      this.bus.connect(this.output);
      this.bus.gain.value = clamp(finite(this.settings?.effectsVolume, 1));
    }
    const volume = clamp(finite(this.settings?.effectsVolume, 1));
    if (this.volume !== volume) {
      this.bus.gain.cancelScheduledValues(ctx.currentTime);
      this.bus.gain.setTargetAtTime(volume, ctx.currentTime, 0.012);
      this.volume = volume;
    }
    return volume > 0 && this.settings?.volume !== 0;
  }
  play(buffer, level, pan = 0, loop = false) {
    const ctx = this.context,
      now = ctx.currentTime;
    if (this.voices.size >= 20) {
      const oldest = [...this.voices].find((v) => !v.loop && !v.stopping);
      if (!oldest) return null;
      this.release(oldest, 0.008);
      // The retiring source remains tracked until ended but cannot exceed the cap.
      return null;
    }
    const source = ctx.createBufferSource(),
      gain = ctx.createGain();
    source.buffer = buffer;
    source.loop = loop;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(level, now + (loop ? 0.045 : 0.002));
    source.connect(gain);
    const panner =
      typeof ctx.createStereoPanner === "function"
        ? ctx.createStereoPanner()
        : null;
    if (panner) {
      panner.pan.value = clamp(pan, -0.65, 0.65);
      gain.connect(panner);
      panner.connect(this.limiter);
    } else gain.connect(this.limiter);
    const voice = { source, gain, panner, loop, level, stopping: false };
    const cleanup = () => {
      source.onended = null;
      source.disconnect();
      gain.disconnect();
      panner?.disconnect();
      this.voices.delete(voice);
      for (const [kind, v] of this.loops)
        if (v === voice) this.loops.delete(kind);
    };
    voice.cleanup = cleanup;
    source.onended = cleanup;
    this.voices.add(voice);
    source.start(now);
    // Explicit stop bounds all one-shots, including those with future internal layers.
    if (!loop) source.stop(now + buffer.duration);
    return voice;
  }
  release(voice, fade = 0.035) {
    if (!voice || voice.stopping) return;
    voice.stopping = true;
    const now = this.context.currentTime,
      param = voice.gain.gain;
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
    else {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
    }
    param.linearRampToValueAtTime(0, now + fade);
    voice.source.stop(now + fade + 0.004);
  }
  event(type, params = {}) {
    if (type && typeof type === "object") {
      params = type;
      type = params.type;
    }
    if (type === "stage") {
      type =
        params.stage === "victory"
          ? "boss-defeat"
          : params.stage === "intro"
            ? "roar"
            : null;
    }
    type = ALIASES[type] || type;
    if (!type || !Object.hasOwn(DURATIONS, type) || !this.ready()) return false;
    const now = this.context.currentTime;
    if (
      now - (this.last.get(type) ?? -Infinity) <
      (type === "ring" ? 0.028 : 0.055)
    )
      return false;
    let pan = finite(
      params.pan,
      type === "ring" ? (this.variation % 2 ? 0.13 : -0.13) : 0,
    );
    let distance = 1;
    // Caller supplies listener.right in world space, avoiding camera/yaw assumptions.
    if (params.position && params.listener) {
      const d = {
        x: finite(params.position.x) - finite(params.listener.x),
        y: finite(params.position.y) - finite(params.listener.y),
        z: finite(params.position.z) - finite(params.listener.z),
      };
      const length = Math.hypot(d.x, d.y, d.z);
      const right = params.listener.right;
      if (right && length) {
        const rightLength =
          Math.hypot(finite(right.x), finite(right.y), finite(right.z)) || 1;
        pan =
          (0.55 *
            (d.x * finite(right.x) +
              d.y * finite(right.y) +
              d.z * finite(right.z))) /
          (length * rightLength);
      }
      distance = 1 / (1 + Math.max(0, length - 6) * 0.022);
    }
    const level =
      {
        ring: 0.19,
        "ring-loss": 0.24,
        roar: 0.36,
        "boss-defeat": 0.4,
        "collapse-impact": 0.43,
        "boss-hit": 0.38,
        "rift-close": 0.4,
        "machine-stop": 0.32,
      }[type] ?? 0.27;
    const buffers = this.bank[type];
    const voice = this.play(
      buffers[this.variation++ % buffers.length],
      level * distance * clamp(finite(params.intensity, 1), 0, 1.2),
      pan,
    );
    if (!voice) return false;
    this.last.set(type, now);
    if (type === "machine-stop") this.stopLoop("rumble");
    return true;
  }
  stopLoop(kind) {
    const voice = this.loops.get(kind);
    this.loops.delete(kind);
    this.release(voice, 0.06);
  }
  movement(s, playing) {
    if (!playing || !s || !this.ready()) {
      this.silence();
      return;
    }
    const speed = Math.abs(finite(s.player?.speed));
    const activeStage = !["intro", "victory", "defeat", "hit"].includes(
      s.stage,
    );
    const kind =
      s.stage === "victory" && finite(s.age) < 5
        ? "rumble"
        : activeStage && (s.rail || s.action === "grind")
          ? "rail"
          : activeStage &&
              ["skate", "slide"].includes(s.action) &&
              finite(s.player?.y) < 0.2 &&
              speed > 1
            ? "skate"
            : null;
    for (const key of this.loops.keys()) if (key !== kind) this.stopLoop(key);
    if (!kind) return;
    const level =
      kind === "rumble"
        ? 0.2 * clamp(1 - finite(s.age) / 6, 0.1, 1)
        : kind === "rail"
          ? 0.19
          : 0.07 + clamp(speed / 19) * 0.085;
    let voice = this.loops.get(kind);
    if (!voice) {
      voice = this.play(this.bank[`${kind}Loop`], level, 0, true);
      if (!voice) return;
      this.loops.set(kind, voice);
    }
    const now = this.context.currentTime;
    const rate =
      kind === "rumble"
        ? 0.85
        : kind === "rail"
          ? 1.12
          : 0.68 + clamp(speed / 19) * 0.7;
    voice.source.playbackRate.setTargetAtTime(rate, now, 0.07);
    voice.gain.gain.setTargetAtTime(level, now + 0.045, 0.055);
    voice.panner?.pan.setTargetAtTime(
      kind === "skate" ? Math.sin(finite(s.time) * 2.7) * 0.08 : 0,
      now,
      0.08,
    );
  }
  silence() {
    if (this.disposed) return;
    for (const voice of this.voices) this.release(voice);
    this.loops.clear();
    this.last.clear();
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const voice of [...this.voices]) {
      voice.source.stop();
      voice.cleanup();
    }
    this.loops.clear();
    this.last.clear();
    this.limiter?.disconnect();
    this.bus?.disconnect();
    this.bank = null;
    this.game = null;
  }
}
