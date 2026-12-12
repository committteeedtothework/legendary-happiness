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
  impact: [142, 60, 0.16, "triangle"],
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
  const [f, end, length, wave] = cues[effect] || [240, 140, 0.19, "triangle"];
  const gain = ctx.createGain();
  gain.connect(audio.effectsOutput);
  const volume = Math.max(0, Math.min(1, settings.psychicVolume ?? 0.72));
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.095 * volume + 0.0001, now + 0.035);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
  for (const harmonic of length > 0.7 ? [1, 1.5, 2] : [1, 1.5]) {
    const oscillator = ctx.createOscillator(),
      color = ctx.createGain();
    oscillator.type = harmonic === 1 ? wave : "sine";
    oscillator.frequency.setValueAtTime(f * harmonic, now);
    oscillator.frequency.exponentialRampToValueAtTime(
      end * harmonic,
      now + length * 0.8,
    );
    color.gain.value = harmonic === 1 ? 1 : 0.25;
    oscillator.connect(color).connect(gain);
    oscillator.start(now);
    oscillator.stop(now + length);
    oscillator.onended = () => {
      oscillator.disconnect();
      color.disconnect();
      if (harmonic === 1) gain.disconnect();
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
