import { prepareBiolizardTrack, BiolizardTrack } from "./biolizard-track.js";
import { BiolizardSfx } from "./biolizard-sfx.js";
// The supplied full recording and the original effects have independent buses.
export class BiolizardAudio {
  constructor(game) {
    this.g = game;
    this.session = null;
    this.sfx = new BiolizardSfx(game);
    this.markers = new Set();
  }
  async prepare() {
    this.g.audio.unlock();
    const ctx = this.g.audio.context;
    if (ctx) {
      this.buffer = await prepareBiolizardTrack(ctx);
      this.sfx.ready();
    }
  }
  reset() {
    this.track?.dispose();
    this.track = null;
    this.session = null;
    this.error = null;
    this.markers.clear();
    this.sfx.silence();
  }
  frame(s, playing, musicPlaying = playing) {
    this.g.audio.updateVolume();
    if (this.buffer && this.session !== s) {
      this.reset();
      this.session = s;
      this.track = new BiolizardTrack(
        this.g.audio.context,
        this.g.audio.master,
        this.buffer,
      );
      this.track.elapsed = Number.isFinite(s.musicTime) ? s.musicTime : 0;
      this.lastY = s.player.y;
      this.lastAction = s.action;
      if (s.stage === "victory") {
        // Restored checkpoints do not replay sounds that happened before saving.
        if (s.age >= 2.5) this.markers.add("collapse-impact");
        if (s.age >= 5) this.markers.add("machine-stop");
      }
      if (s.stage === "intro" && s.age < 0.15) this.event({ type: "roar" });
    }
    this.sfx.movement(s, playing);
    if (playing) {
      if (s.stage === "victory")
        for (const [age, type] of [
          [2.5, "collapse-impact"],
          [5, "machine-stop"],
        ])
          if (s.age >= age && !this.markers.has(type)) {
            this.markers.add(type);
            this.event({ type });
          }
      if (
        this.lastY > 0.02 &&
        s.player.y <= 0.02 &&
        !["victory", "defeat", "hit"].includes(s.stage)
      )
        this.event({ type: "land", intensity: 0.45 });
      if (s.action === "slide" && this.lastAction !== "slide")
        this.event({ type: "spin", intensity: 0.6 });
      this.lastY = s.player.y;
      this.lastAction = s.action;
    }
    if (!this.track) return;
    this.track.volume =
      this.g.settings.biolizardMusic === false
        ? 0
        : (this.g.settings.musicVolume ?? 0.45);
    if (musicPlaying)
      this.track.play().catch((e) => {
        this.error = e.message;
      });
    else this.track.pause();
    s.musicTime = this.track.elapsed;
  }
  event(e) {
    const s = this.session,
      view = this.g.biolizard?.view,
      camera = view?.camera || this.g.renderer?.camera;
    let position = e.position;
    if (
      !position &&
      s &&
      [
        "shot",
        "charge",
        "boss-hit",
        "roar",
        "stage",
        "boss-defeat",
        "collapse-impact",
        "machine-stop",
      ].includes(e.type)
    )
      position =
        e.type === "shot"
          ? {
              x: Math.sin(s.bossYaw) * 18,
              y: e.high ? 1.9 : 0.6,
              z: Math.cos(s.bossYaw) * 18,
            }
          : { x: 0, y: 6, z: 0 };
    const m = camera?.matrixWorld.elements;
    return this.sfx.event(e.type, {
      ...e,
      position,
      listener: camera
        ? {
            x: camera.position.x,
            y: camera.position.y,
            z: camera.position.z,
            right: { x: m[0], y: m[1], z: m[2] },
          }
        : undefined,
    });
  }
  silence() {
    this.track?.pause();
    this.silenceEffects();
  }
  silenceEffects() {
    this.sfx.silence();
  }
}
