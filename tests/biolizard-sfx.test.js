import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { BiolizardSfx, createBiolizardSfxBank } from "../src/biolizard-sfx.js";

class Param {
  constructor(value = 0) {
    this.value = value;
    this.calls = [];
  }
  record(name, value, time, extra) {
    this.calls.push([name, value, time, extra]);
    this.value = value;
  }
  setValueAtTime(v, t) {
    this.record("set", v, t);
  }
  linearRampToValueAtTime(v, t) {
    this.record("linear", v, t);
  }
  setTargetAtTime(v, t, c) {
    this.record("target", v, t, c);
  }
  cancelScheduledValues(t) {
    this.calls.push(["cancel", t]);
  }
  cancelAndHoldAtTime(t) {
    this.calls.push(["hold", t]);
  }
}
function context(sampleRate = 22050, stereo = true) {
  const nodes = [];
  const node = (kind, fields = {}) => {
    const n = {
      kind,
      connections: [],
      disconnected: false,
      connect(target) {
        this.connections.push(target);
        return target;
      },
      disconnect() {
        this.disconnected = true;
        this.connections = [];
      },
      ...fields,
    };
    nodes.push(n);
    return n;
  };
  return {
    nodes,
    sampleRate,
    currentTime: 0,
    state: "running",
    createBuffer(channels, length, rate) {
      const data = Array.from(
        { length: channels },
        () => new Float32Array(length),
      );
      return {
        duration: length / rate,
        sampleRate: rate,
        length,
        numberOfChannels: channels,
        getChannelData: (i) => data[i],
      };
    },
    createGain: () => node("gain", { gain: new Param(1) }),
    createWaveShaper: () => node("limiter"),
    createBufferSource: () =>
      node("source", {
        playbackRate: new Param(1),
        start(t) {
          this.started = t;
        },
        stops: [],
        stop(t) {
          this.stops.push(t);
        },
        end() {
          this.onended?.();
        },
      }),
    ...(stereo
      ? { createStereoPanner: () => node("panner", { pan: new Param() }) }
      : {}),
  };
}
const rms = (data) =>
  Math.sqrt(data.reduce((sum, x) => sum + x * x, 0) / data.length);
const digest = (buffer) =>
  createHash("sha256")
    .update(Buffer.from(buffer.getChannelData(0).buffer))
    .digest("hex");

test("all original one-shots have finite samples, bounded peaks, quiet tails and silent endpoints at browser rates", () => {
  for (const rate of [22050, 44100, 48000]) {
    const bank = createBiolizardSfxBank(context(rate));
    for (const [name, buffers] of Object.entries(bank)) {
      if (!Array.isArray(buffers)) continue;
      for (const buffer of buffers) {
        const data = buffer.getChannelData(0);
        assert.ok(buffer.duration <= 1.5 + 1 / rate, name);
        assert.equal(data[0], 0, name);
        assert.equal(Math.abs(data.at(-1)), 0, name);
        assert.ok(
          data.every((x) => Number.isFinite(x) && Math.abs(x) <= 0.761),
          name,
        );
        assert.ok(rms(data) > 0.035, `${name} must be audible`);
        assert.ok(
          rms(data.slice(-Math.floor(rate * 0.015))) < 0.018,
          `${name} tail`,
        );
        assert.ok(
          Math.abs(data.reduce((a, b) => a + b, 0) / data.length) < 0.001,
          `${name} DC`,
        );
      }
    }
  }
});
test("sound variants are deterministic and perceptually distinct families have different signals", () => {
  const ctx = context(),
    a = createBiolizardSfxBank(ctx),
    b = createBiolizardSfxBank(context());
  assert.equal(createBiolizardSfxBank(ctx), a, "cache per context");
  const hashes = [];
  for (const [name, buffers] of Object.entries(a)) {
    if (!Array.isArray(buffers)) continue;
    assert.deepEqual(buffers.map(digest), b[name].map(digest));
    hashes.push(...buffers.map(digest));
  }
  assert.equal(new Set(hashes).size, hashes.length);
  const centroid = (buffer) => {
    const d = buffer.getChannelData(0);
    let derivative = 0,
      power = 0;
    for (let i = 1; i < d.length; i++) {
      derivative += (d[i] - d[i - 1]) ** 2;
      power += d[i] ** 2;
    }
    return derivative / power;
  };
  assert.ok(
    centroid(a.ring[0]) > centroid(a.roar[0]) * 3,
    "ring reads much brighter than the roar",
  );
});
test("movement tiles have no loop-boundary discontinuity beyond their local waveform slope", () => {
  for (const rate of [22050, 48000]) {
    const bank = createBiolizardSfxBank(context(rate));
    for (const name of ["skateLoop", "railLoop", "rumbleLoop"]) {
      const data = bank[name].getChannelData(0);
      assert.ok(data.every((x) => Number.isFinite(x) && Math.abs(x) < 0.7));
      let maxStep = 0;
      for (let i = 1; i < data.length; i++)
        maxStep = Math.max(maxStep, Math.abs(data[i] - data[i - 1]));
      assert.ok(Math.abs(data[0] - data.at(-1)) <= maxStep * 1.01, name);
      assert.ok(rms(data) > 0.12 && rms(data) < 0.3, name);
    }
  }
});
test("explicit output routes all cues through a bounded limiter and never touches music/master gain", () => {
  const ctx = context(),
    output = ctx.createGain(),
    unrelatedMusic = ctx.createGain();
  const sfx = new BiolizardSfx(ctx, output);
  assert.equal(sfx.event("ring", { pan: 99 }), true);
  const [voice] = sfx.voices;
  assert.equal(voice.source.connections[0], voice.gain);
  assert.equal(voice.gain.connections[0], voice.panner);
  assert.equal(voice.panner.connections[0], sfx.limiter);
  assert.deepEqual(sfx.limiter.connections, [sfx.bus]);
  assert.deepEqual(sfx.bus.connections, [output]);
  assert.equal(voice.panner.pan.value, 0.65);
  assert.equal(output.gain.calls.length, 0);
  assert.equal(unrelatedMusic.gain.calls.length, 0);
  assert.ok(sfx.limiter.curve.every((x) => Math.abs(x) < 0.84));
  assert.equal(sfx.event("ring"), false, "same-frame duplicate coalesced");
  ctx.currentTime = 0.05;
  assert.equal(sfx.event({ type: "ring" }), true);
  for (const v of [...sfx.voices]) v.source.end();
  assert.equal(sfx.voices.size, 0);
  assert.ok(
    voice.source.disconnected &&
      voice.gain.disconnected &&
      voice.panner.disconnected,
  );
});
test("gain ownership is explicit, live optional effectsVolume is smoothed, master stays upstream", () => {
  const ctx = context(),
    output = ctx.createGain(),
    settings = { effectsVolume: 0.35, volume: 0.8 };
  const sfx = new BiolizardSfx(ctx, output, settings);
  sfx.event("jump");
  assert.equal(sfx.bus.gain.value, 0.35);
  settings.effectsVolume = 0.1;
  ctx.currentTime = 0.1;
  sfx.event("shot");
  assert.equal(sfx.bus.gain.calls.at(-1)[1], 0.1);
  settings.effectsVolume = 0;
  assert.equal(sfx.event("ring"), false);
  assert.equal(sfx.bus.gain.calls.at(-1)[1], 0);
  settings.effectsVolume = 1;
  settings.volume = 0;
  assert.equal(sfx.event("ring"), false);
  assert.equal(output.gain.calls.length, 0);
});
test("game constructor waits for existing audio unlock and gracefully supports mono-only contexts", () => {
  const game = { audio: {}, settings: { effectsVolume: 0.5, volume: 0.8 } };
  const sfx = new BiolizardSfx(game);
  assert.equal(sfx.event("ring"), false);
  const ctx = context(22050, false);
  game.audio.context = ctx;
  game.audio.master = ctx.createGain();
  assert.equal(sfx.event("ring"), true);
  assert.equal([...sfx.voices][0].panner, null);
  assert.deepEqual([...sfx.voices][0].gain.connections, [sfx.limiter]);
  ctx.state = "closed";
  assert.equal(sfx.event("jump"), false);
});
test("prepare can bind an existing context/output before playback and never rebinds live routing", () => {
  const sfx = new BiolizardSfx(),
    ctx = context(),
    output = ctx.createGain();
  assert.equal(sfx.event("ring"), false);
  assert.equal(sfx.prepare(ctx, output), true);
  assert.equal(sfx.voices.size, 0);
  assert.equal(sfx.prepare(ctx, output), true);
  assert.equal(sfx.prepare(ctx, ctx.createGain()), false);
  assert.equal(sfx.event("ring"), true);
  sfx.dispose();
  assert.equal(sfx.prepare(ctx, output), false);
});
test("positional events normalize supplied listener right, attenuate distance and accept aliases", () => {
  const ctx = context(),
    sfx = new BiolizardSfx(ctx, ctx.createGain());
  sfx.event("energy-shot", {
    position: { x: 30, y: 0, z: 0 },
    listener: { x: 0, y: 0, z: 0, right: { x: 2, y: 0, z: 0 } },
  });
  const [voice] = sfx.voices;
  assert.ok(Math.abs(voice.panner.pan.value - 0.55) < 1e-6);
  assert.ok(voice.level < 0.27);
  assert.equal(sfx.event("unknown"), false);
});
test("movement follows actual action/grounding and rail state, handles rumble and pause releases", () => {
  const ctx = context(),
    sfx = new BiolizardSfx(ctx, ctx.createGain());
  const state = {
    stage: "chase",
    action: "skate",
    time: 2,
    age: 0,
    player: { speed: 12, y: 0 },
  };
  sfx.movement(state, true);
  const skate = sfx.loops.get("skate");
  assert.ok(skate.source.loop);
  for (let frame = 0; frame < 100; frame++) sfx.movement(state, true);
  assert.equal(sfx.voices.size, 1, "movement is not one shot per frame");
  state.player.y = 2;
  sfx.movement(state, true);
  assert.equal(sfx.loops.size, 0);
  assert.equal(skate.stopping, true);
  assert.ok(skate.source.stops.at(-1) <= ctx.currentTime + 0.065);
  skate.source.end();
  state.rail = { t: 0.2 };
  state.stage = "exposed";
  sfx.movement(state, true);
  assert.ok(sfx.loops.has("rail"));
  state.stage = "victory";
  sfx.movement(state, true);
  assert.ok(sfx.loops.has("rumble"));
  assert.equal(sfx.loops.has("rail"), false);
  state.age = 5.1;
  sfx.movement(state, true);
  assert.equal(sfx.loops.size, 0);
  sfx.event("boss-defeat");
  sfx.movement(state, false);
  assert.ok([...sfx.voices].every((v) => v.stopping));
  for (const v of [...sfx.voices]) v.source.end();
  assert.equal(sfx.voices.size, 0);
});
test("victory/rift cues remain bounded and overload, silence, disposal never leak or stop another bus", () => {
  const ctx = context(),
    output = ctx.createGain(),
    sfx = new BiolizardSfx(ctx, output);
  for (const type of [
    "boss-defeat",
    "collapse-impact",
    "machine-stop",
    "rift-close",
    "rift-charge",
    "charge",
  ]) {
    assert.equal(sfx.event(type), true);
    const voice = [...sfx.voices].at(-1);
    assert.ok(voice.source.stops[0] <= ctx.currentTime + 1.5);
  }
  for (let i = 0; i < 100; i++) {
    ctx.currentTime += 0.06;
    sfx.event("jump");
  }
  assert.ok(sfx.voices.size <= 20);
  sfx.silence();
  for (const v of sfx.voices) {
    assert.ok(v.source.stops.at(-1) <= ctx.currentTime + 0.04);
    assert.equal(v.gain.gain.calls.at(-1)[1], 0);
  }
  const old = [...sfx.voices];
  sfx.dispose();
  sfx.dispose();
  sfx.silence();
  assert.equal(sfx.voices.size, 0);
  assert.equal(sfx.event("ring"), false);
  sfx.movement({}, true);
  assert.ok(old.every((v) => v.source.disconnected && v.gain.disconnected));
  assert.equal(output.disconnected, false);
  assert.equal(sfx.bus.disconnected, true);
  assert.equal(sfx.limiter.disconnected, true);
});
