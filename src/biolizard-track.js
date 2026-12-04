import { assetArrayBuffer } from "./asset-source.js";
import { BIOLIZARD_MUSIC } from "./biolizard-music-data.js";
const decoded = new WeakMap();
export function prepareBiolizardTrack(context) {
  let buffer = decoded.get(context);
  if (!buffer) {
    buffer = assetArrayBuffer(BIOLIZARD_MUSIC).then((b) =>
      context.decodeAudioData(b),
    );
    decoded.set(context, buffer);
    buffer.catch(() => decoded.delete(context));
  }
  return buffer;
}
// Play the complete decoded recording, with no shortened loop region or seek on start.
export class BiolizardTrack {
  constructor(context, output, buffer) {
    this.context = context;
    this.buffer = buffer;
    this.duration = buffer.duration;
    this.offset = 0;
    this.paused = true;
    this.gain = context.createGain();
    this.gain.connect(output);
  }
  get elapsed() {
    return (
      this.offset +
      (this.paused ? 0 : this.context.currentTime - this.startedAt)
    );
  }
  get currentTime() {
    return this.elapsed % this.duration;
  }
  get loops() {
    return Math.floor(this.elapsed / this.duration);
  }
  set elapsed(value) {
    const playing = !this.paused;
    this.pause();
    this.offset = Math.max(0, Number(value) || 0);
    if (playing) this.play();
  }
  async play() {
    if (!this.paused || this.disposed) return;
    if (this.context.state !== "running") await this.context.resume();
    if (!this.paused || this.disposed) return;
    if (this.context.state !== "running")
      throw Error(
        "Audio is paused by the browser. Resume the fight to enable music.",
      );
    const source = this.context.createBufferSource();
    source.buffer = this.buffer;
    source.loop = true;
    source.loopStart = 0;
    source.loopEnd = this.duration;
    source.connect(this.gain);
    this.source = source;
    this.startedAt = this.context.currentTime;
    this.paused = false;
    source.start(0, this.offset % this.duration);
  }
  pause() {
    if (this.paused) return;
    this.offset = this.elapsed;
    this.paused = true;
    const source = this.source;
    this.source = null;
    source?.stop();
    source?.disconnect();
  }
  set volume(value) {
    this.gain.gain.setTargetAtTime(
      Math.max(0, Math.min(1, value)),
      this.context.currentTime,
      0.025,
    );
  }
  dispose() {
    this.pause();
    this.disposed = true;
    this.gain.disconnect();
  }
}
