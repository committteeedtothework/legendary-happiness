const cues = {
  charge: [117, 248, 0.19, "sine"],
  blast: [390, 106, 0.24, "triangle"],
  grip: [140, 255, 0.21, "triangle"],
  barrier: [298, 463, 0.25, "sine"],
  flight: [98, 154, 0.3, "sine"],
  repulse: [180, 68, 0.34, "triangle"],
  attract: [135, 275, 0.28, "sine"],
  reinforce: [140, 210, 0.28, "triangle"],
  detect: [480, 740, 0.17, "sine"],
  absorb: [440, 162, 0.24, "sine"],
  exorcise: [350, 700, 0.42, "triangle"],
  awakening: [72, 286, 1.08, "triangle"],
  unknown: [51, 86, 1.3, "sawtooth"],
  exhaustion: [240, 91, 0.39, "sine"],
  airWhip: [840, 220, 0.2, "sine"],
  pin: [210, 375, 0.22, "sine"],
  crush: [340, 109, 0.31, "triangle"],
  bend: [620, 350, 0.46, "sine"],
  burstDash: [95, 270, 0.28, "triangle"],
  output: [210, 65, 0.32, "triangle"],
  umbrellaBash: [345, 165, 0.25, "triangle"],
  businessCard: [890, 570, 0.13, "sine"],
  spiritBeam: [310, 530, 0.39, "triangle"],
  spiritCommand: [470, 640, 0.26, "sine"],
  salt: [680, 245, 0.14, "sine"],
  airStep: [778, 307, 0.28, "sine"],
  pinField: [183, 530, 0.3, "sine"],
  backdraft: [278, 73, 0.42, "triangle"],
  redGuard: [94, 236, 0.29, "triangle"],
  canopyBurst: [470, 193, 0.44, "sine"],
  spiritLink: [396, 676, 0.53, "sine"],
  rush: [165, 96, 0.15, "triangle"],
  surprise: [740, 530, 0.14, "triangle"],
  distract: [622, 351, 0.29, "sine"],
  dodge: [194, 342, 0.14, "sine"],
  consult: [329, 494, 0.38, "sine"],
  "mogami_spirit:wind": [151, 113, 0.74, "sine"],
  "mogami_spirit:strike": [426, 77, 0.42, "triangle"],
  "mogami_spirit:defeat": [523, 46, 1.24, "sine"],
  "toichiro_overload:wind": [85, 334, 0.66, "triangle"],
  "toichiro_overload:strike": [182, 45, 0.47, "triangle"],
  "toichiro_overload:defeat": [195, 29, 1.32, "triangle"],
  "divine_dimple:wind": [254, 419, 0.53, "sine"],
  "divine_dimple:strike": [110, 166, 0.55, "triangle"],
  "divine_dimple:defeat": [619, 166, 1.06, "sine"],
  impact: [142, 60, 0.16, "triangle"],
};
const voices = {
  mob: [1, 1.5, 2],
  teru: [1.12, 2.01, 2.53],
  ritsu: [0.9, 1.34, 1.8],
  sho: [0.91, 1.77, 2.47],
  toichiro: [0.72, 1.08, 1.61],
  serizawa: [0.99, 1.61, 2.16],
  dimple: [1.17, 1.84, 2.39],
  reigen: [1.04, 1.95],
};
export function psychicSound(audio, effect, settings) {
  if (
    settings.psychicAudio === false ||
    !audio?.context ||
    !audio.effectsOutput ||
    audio.context.state !== "running"
  )
    return;
  const ctx = audio.context,
    now = ctx.currentTime;
  if (now - (audio.lastPsychicCue ?? -1) < 0.05) return;
  audio.lastPsychicCue = now;
  const [cue, discipline] = String(effect).split("@", 2);
  const [f, end, length, wave] = cues[cue] || [240, 140, 0.19, "triangle"];
  const gain = ctx.createGain();
  gain.connect(audio.effectsOutput);
  const volume = Math.max(0, Math.min(1, settings.psychicVolume ?? 0.72));
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.095 * volume + 0.0001, now + 0.035);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
  const partials =
    voices[discipline] || (length > 0.7 ? [1, 1.5, 2] : [1, 1.5]);
  for (const [i, harmonic] of partials.entries()) {
    const oscillator = ctx.createOscillator(),
      color = ctx.createGain();
    oscillator.type = i === 0 ? wave : "sine";
    oscillator.frequency.setValueAtTime(f * harmonic, now);
    oscillator.frequency.exponentialRampToValueAtTime(
      end * harmonic,
      now + length * 0.8,
    );
    color.gain.value = i === 0 ? 1 : 0.18 / i;
    oscillator.connect(color).connect(gain);
    oscillator.start(now);
    oscillator.stop(now + length);
    oscillator.onended = () => {
      oscillator.disconnect();
      color.disconnect();
      if (i === 0) gain.disconnect();
    };
  }
}

const scores = {
  mogami_spirit: {
    bpm: 98,
    root: 38,
    bass: [0, -1, 3, -1],
    lead: [12, 19, 18, 15, 11, 17, 22, 15],
  },
  toichiro_overload: {
    bpm: 126,
    root: 35,
    bass: [0, 3, 5, 1],
    lead: [12, 15, 19, 25, 17, 20, 24, 13],
  },
  divine_dimple: {
    bpm: 108,
    root: 41,
    bass: [0, 5, -2, 3],
    lead: [12, 19, 22, 17, 15, 24, 17, 14],
  },
};
export class PsychicScore {
  constructor(context, output) {
    this.context = context;
    this.output = context.createGain();
    this.output.gain.value = 0;
    this.output.connect(output);
    this.step = 0;
  }
  gain(value) {
    if (this.volume === value) return;
    this.volume = value;
    this.output.gain.setTargetAtTime(value, this.context.currentTime, 0.13);
  }
  note(midi, start, length, volume, wave, end) {
    const oscillator = this.context.createOscillator(),
      envelope = this.context.createGain();
    const frequency = 440 * 2 ** ((midi - 69) / 12);
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (end)
      oscillator.frequency.exponentialRampToValueAtTime(
        frequency * end,
        start + length * 0.85,
      );
    envelope.gain.setValueAtTime(0.0001, start);
    envelope.gain.exponentialRampToValueAtTime(
      volume,
      start + Math.min(0.014, length * 0.2),
    );
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + length);
    oscillator.connect(envelope).connect(this.output);
    oscillator.start(start);
    oscillator.stop(start + length);
    oscillator.onended = () => {
      oscillator.disconnect();
      envelope.disconnect();
    };
  }
  update(boss, volume) {
    const score = scores[boss?.type];
    const now = this.context.currentTime;
    if (!score || !volume || this.context.state !== "running") {
      this.gain(0);
      this.boss = null;
      return false;
    }
    if (this.boss !== boss.id) {
      this.boss = boss.id;
      this.next = now + 0.02;
      this.step = 0;
    }
    this.gain(volume * 0.65);
    if (now - this.next > 0.25) this.next = now + 0.02;
    const phase = boss.psiPhase || 1;
    const beat = 30 / (score.bpm + (phase - 1) * 4);
    while (this.next <= now + 0.1) {
      const i = this.step++,
        beatInBar = i % 8,
        bar = Math.floor(i / 8) % 4;
      const base = score.root + score.bass[bar];
      if (beatInBar === 0 || beatInBar === 4)
        this.note(36, this.next, beat * 0.9, 0.17, "sine", 0.48);
      if (beatInBar % 2 === 0 || (phase >= 2 && beatInBar === 7))
        this.note(
          base + (beatInBar === 4 ? 7 : 0),
          this.next,
          beat * 1.67,
          0.108,
          "triangle",
        );
      if ([0, 3, 5, 6].includes(beatInBar) || (phase === 3 && beatInBar % 2))
        this.note(
          score.root + score.lead[(beatInBar + bar * 3) % 8],
          this.next + 0.031,
          beat * 2.4,
          0.058,
          "sine",
        );
      this.next += beat;
    }
    return true;
  }
}
