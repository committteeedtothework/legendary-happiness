// Original synthesised chamber/encounter sound, using the existing volume bus.
export class BiolizardAudio {
  constructor(game) {
    this.g = game;
    this.nodes = new Set();
    this.next = 0;
    this.beat = 0;
  }
  note(
    frequency,
    end,
    duration = 0.16,
    level = 0.08,
    type = "sine",
    music = false,
  ) {
    const a = this.g.audio,
      ctx = a.context;
    if (!ctx || !a.master) return;
    const volume = music
      ? this.g.settings.musicEnabled === false
        ? 0
        : (this.g.settings.musicVolume ?? 0.6)
      : (this.g.settings.effectsVolume ?? 1);
    if (!this.g.settings.volume || !volume) return;
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + duration);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level * volume, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(a.master);
    osc.start();
    osc.stop(t + duration + 0.02);
    this.nodes.add(gain);
    osc.onended = () => {
      this.nodes.delete(gain);
      osc.disconnect();
      gain.disconnect();
    };
  }
  frame(s, playing) {
    this.g.audio.updateVolume();
    if (!playing) {
      this.silence();
      this.next = s.time;
      return;
    }
    if (s.time >= this.next) {
      this.next = s.time + 0.375;
      const notes = [55, 55, 65.4, 55, 49, 49, 65.4, 73.4];
      this.note(
        notes[this.beat % 8],
        notes[this.beat % 8],
        0.27,
        0.095,
        "triangle",
        true,
      );
      if (this.beat % 2 === 0) this.note(105, 32, 0.16, 0.09, "sine", true);
      this.beat++;
    }
  }
  event(e) {
    const sounds = {
      jump: [280, 620, 0.16, 0.05],
      homing: [620, 120, 0.24, 0.08],
      egg: [620, 1250, 0.16, 0.07],
      grind: [140, 700, 0.7, 0.045],
      ring: [1100, 1650, 0.2, 0.035],
      shot: [150, 54, 0.3, 0.075],
      damage: [100, 34, 0.4, 0.1],
      "boss-hit": [78, 28, 0.65, 0.15],
      launch: [330, 870, 0.25, 0.06],
    };
    if (sounds[e.type]) this.note(...sounds[e.type]);
  }
  silence() {
    const ctx = this.g.audio.context;
    if (!ctx) return;
    for (const gain of this.nodes) {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.018);
    }
    this.nodes.clear();
  }
}
