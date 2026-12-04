import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

const moduleSource = readFileSync(
  new URL("../../src/biolizard-sfx.js", import.meta.url),
  "utf8",
);

test("real Web Audio overlap stays bounded, obeys both external volume buses and cleans up", async ({
  page,
}) => {
  const result = await page.evaluate(async (source) => {
    const { BiolizardSfx } = await import(
      URL.createObjectURL(new Blob([source], { type: "text/javascript" }))
    );
    const render = async (
      masterVolume,
      effectsVolume,
      pan = 0,
      overlap = false,
    ) => {
      const ctx = new OfflineAudioContext(2, 48000 * 2, 48000);
      const master = ctx.createGain(),
        effects = ctx.createGain();
      master.gain.value = masterVolume;
      effects.gain.value = effectsVolume;
      effects.connect(master);
      master.connect(ctx.destination);
      const sfx = new BiolizardSfx(ctx, effects);
      if (overlap) {
        for (const name of [
          "ring",
          "ring-loss",
          "jump",
          "spin",
          "homing",
          "grind",
          "impact",
          "damage",
          "boss-hit",
          "roar",
          "shot",
          "egg",
          "launch",
          "boss-defeat",
          "collapse-impact",
          "machine-stop",
          "rift-close",
          "rift-charge",
          "charge",
        ])
          sfx.event(name, { pan });
      } else sfx.event("ring", { pan });
      const buffer = await ctx.startRendering();
      const left = buffer.getChannelData(0),
        right = buffer.getChannelData(1);
      const energy = (d) => d.reduce((sum, x) => sum + x * x, 0);
      let peak = 0,
        tail = 0,
        finite = true;
      for (const channel of [left, right])
        for (let i = 0; i < channel.length; i++) {
          finite &&= Number.isFinite(channel[i]);
          peak = Math.max(peak, Math.abs(channel[i]));
          if (i >= 48000 * 1.6) tail = Math.max(tail, Math.abs(channel[i]));
        }
      const active = sfx.voices.size;
      sfx.dispose();
      return {
        peak,
        tail,
        finite,
        active,
        left: energy(left),
        right: energy(right),
      };
    };
    return {
      full: await render(1, 1),
      half: await render(1, 0.5),
      masterHalf: await render(0.5, 1),
      masterMute: await render(0, 1),
      effectsMute: await render(1, 0),
      right: await render(1, 1, 0.55),
      overlap: await render(0.8, 0.7, 0, true),
    };
  }, moduleSource);
  expect(result.full.peak).toBeGreaterThan(0.03);
  expect(result.half.peak / result.full.peak).toBeCloseTo(0.5, 5);
  expect(result.masterHalf.peak / result.full.peak).toBeCloseTo(0.5, 5);
  expect(result.masterMute.peak).toBe(0);
  expect(result.effectsMute.peak).toBe(0);
  expect(result.right.right).toBeGreaterThan(result.right.left * 3);
  expect(result.overlap.peak).toBeLessThan(0.84 * 0.8 * 0.7);
  expect(result.overlap.peak).toBeGreaterThan(0.06);
  for (const render of Object.values(result)) {
    expect(render.finite).toBe(true);
    expect(render.tail).toBe(0);
    expect(render.active).toBe(0);
  }
});

test("real pause silences victory rumble and long one-shots while preserving unrelated output", async ({
  page,
}) => {
  const result = await page.evaluate(async (source) => {
    const { BiolizardSfx } = await import(
      URL.createObjectURL(new Blob([source], { type: "text/javascript" }))
    );
    const ctx = new OfflineAudioContext(2, 48000, 48000);
    const master = ctx.createGain();
    master.connect(ctx.destination);
    const sfx = new BiolizardSfx(ctx, master);
    sfx.event("boss-defeat");
    sfx.movement(
      { stage: "victory", age: 0, player: { speed: 0, y: 0 } },
      true,
    );
    const suspended = ctx.suspend(0.2),
      rendering = ctx.startRendering();
    await suspended;
    sfx.silence();
    const releaseAt = ctx.currentTime;
    await ctx.resume();
    const data = (await rendering).getChannelData(0);
    let before = 0,
      after = 0,
      maxReleaseStep = 0;
    for (let i = 1; i < data.length; i++) {
      if (i < releaseAt * 48000) before = Math.max(before, Math.abs(data[i]));
      if (i > (releaseAt + 0.05) * 48000)
        after = Math.max(after, Math.abs(data[i]));
      if (i > (releaseAt + 0.03) * 48000 && i < (releaseAt + 0.045) * 48000)
        maxReleaseStep = Math.max(
          maxReleaseStep,
          Math.abs(data[i] - data[i - 1]),
        );
    }
    const active = sfx.voices.size;
    sfx.dispose();
    // The destination belongs to the caller and is still usable after disposal.
    const external = ctx.createGain();
    external.connect(master);
    return { before, after, active, maxReleaseStep };
  }, moduleSource);
  expect(result.before).toBeGreaterThan(0.02);
  expect(result.after).toBe(0);
  expect(result.active).toBe(0);
  expect(result.maxReleaseStep).toBeLessThan(0.03);
});
