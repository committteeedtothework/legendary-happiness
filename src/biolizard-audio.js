import { prepareBiolizardTrack, BiolizardTrack } from "./biolizard-track.js";
// Supplied complete soundtrack plus original encounter effects on the existing volume bus.
export class BiolizardAudio {
  constructor(game) {
    this.g = game;
    this.nodes = new Set();
    this.session = null;
  }
  async prepare() {
    this.g.audio.unlock();
    const ctx = this.g.audio.context;
    if (ctx) this.buffer = await prepareBiolizardTrack(ctx);
  }
  reset() {
    this.track?.dispose();
    this.track = null;
    this.session = null;
    this.error = null;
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
  frame(s, playing, musicPlaying = playing) {
    this.g.audio.updateVolume();
    if (!playing) this.silenceEffects();
    if (this.buffer && this.session !== s) {
      this.reset();
      this.session = s;
      this.track = new BiolizardTrack(
        this.g.audio.context,
        this.g.audio.master,
        this.buffer,
      );
      this.track.elapsed = Number.isFinite(s.musicTime) ? s.musicTime : 0;
    }
    if (!this.track) return;
    this.track.volume =
      this.g.settings.biolizardMusic === false
        ? 0
        : (this.g.settings.musicVolume ?? 0.45);
    if (musicPlaying) {
      this.track.play().catch((e) => {
        this.error = e.message;
      });
    } else this.track.pause();
    s.musicTime = this.track.elapsed;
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
    this.track?.pause();
    this.silenceEffects();
  }
  silenceEffects() {
    const ctx = this.g.audio.context;
    if (!ctx) return;
    for (const gain of this.nodes) {
      gain.gain.cancelScheduledValues(ctx.currentTime);
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.018);
    }
    this.nodes.clear();
  }
}
