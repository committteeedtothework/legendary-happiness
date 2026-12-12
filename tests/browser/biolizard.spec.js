import {Inventory} from "../../src/inventory.js";
import { test, expect } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { biolizardBotInput } from "../helpers/biolizard-bot.js";
const output = "artifacts/verification-2.33.0/browser";
test.afterEach(async ({}, info) => {
  for (const error of info.errors) console.error(error.message);
});
async function create(page) {
  await page.addInitScript(() =>
    localStorage.setItem(
      "dcsmcraft-settings",
      JSON.stringify({
        renderDistance: 2,
        graphics: 1,
        distantTerrain: false,
        frameLimit: 30,
        volume: 0.12,
        effectsVolume: 0.7,
        musicEnabled: false,
        ambientSounds: false,
      }),
    ),
  );
  await page.goto("/");
  await page.waitForFunction(() => window.dcsmcraft?.initialized);
  await page.evaluate(() =>
    dcsmcraft.newWorld({
      name: "Shadow encounter",
      seed: "Wildflower",
      mode: "creative",
      difficulty: "peaceful",
    }),
  );
  await page.waitForFunction(() => dcsmcraft.running);
}
async function enter(page) {
  const rift = await page.evaluate(() => {
    const g = dcsmcraft;
    if (!g.biolizard.summonRift()) throw Error("No safe anomaly");
    return g.biolizard.record.rift;
  });
  await page.evaluate((p) => {
    const g = dcsmcraft;
    Object.assign(g.player, {
      x: p.x,
      y: p.y,
      z: p.z + 2.5,
      onGround: true,
      vx: 0,
      vy: 0,
      vz: 0,
    });
    g.biolizard.overworld(0.1);
  }, rift);
  await expect(page.locator("#biolizard-rift-prompt")).toBeVisible();
  await page.keyboard.press("KeyE");
  await page.waitForFunction(
    () =>
      dcsmcraft.biolizard.active &&
      dcsmcraft.biolizard.view &&
      !dcsmcraft.biolizard.pending,
  );
}
test("Biolizard renders with depth-aware contact shadows and spatial edge smoothing", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (/Shader Error|GL_INVALID|WebGLProgram/.test(m.text())) errors.push(m.text());
  });
  await page.setViewportSize({ width: 800, height: 500 });
  await create(page);
  await enter(page);
  const render = await page.evaluate(() => {
    const game = dcsmcraft;
    const { view, session } = game.biolizard;
    const graphics = game.settings.graphics;
    try {
      game.settings.graphics = 3;
      view.frame(session, 0);
      const gl = game.renderer.gl;
      return {
        sampledDepth: view.ao.blurMaterial.uniforms.depthBuffer.value === view.ao.normalRenderTarget.depthTexture,
        clipFar: view.ao.blurMaterial.uniforms.cameraFar.value,
        expectedFar: view.camera.far,
        spatialAA: view.composer.passes.some((pass) => pass.constructor === view.smaa.constructor),
        rendered: gl.info.render.calls > 0 && gl.getRenderTarget() === null,
      };
    } finally {
      game.settings.graphics = graphics;
    }
  });
  expect(render).toMatchObject({ sampledDepth: true, clipFar: render.expectedFar, spatialAA: true, rendered: true });
  expect(errors).toEqual([]);
});
test("the supplied Shadow, anomaly, keyboard/pad/touch, checkpoints and safe return preserve the world", async ({
  page,
}) => {
  mkdirSync(output, { recursive: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await create(page);
  await page.evaluate(() => {
    dcsmcraft.player.xp = 92;
    dcsmcraft.inventory.slots[0] = { id: "diamond", count: 17 };
    dcsmcraft.biolizard.scan = 8.1;
    dcsmcraft.biolizard.overworld(0.1);
  });
  expect(await page.evaluate(() => !!dcsmcraft.biolizard.record.rift)).toBe(
    true,
  );
  await page.keyboard.press("Escape");
  await page.locator("[data-action=encounters]").click();
  await expect(page.locator('[data-encounter="biolizard"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await enter(page);
  const before = await page.evaluate(() => {
    const g = dcsmcraft;
    return {
      player: JSON.stringify(g.player),
      inventory: JSON.stringify(g.inventory.export()),
      tick: g.tickCount,
      time: g.time,
      xp: g.player.xp,
      shadowBones: Object.keys(g.biolizard.view.avatar.bones).length,
    };
  });
  expect(before.shadowBones).toBe(189);
  const model = await page.evaluate(() => {
    const b = dcsmcraft.biolizard.view.boss;
    const meshes = [];
    b.model.traverse((o) => {
      if (o.isMesh)
        meshes.push({ textured: !!o.material.map, skinned: !!o.isSkinnedMesh });
    });
    return {
      bones: Object.keys(b.bones).length,
      clips: [...b.actions.keys()],
      meshes,
    };
  });
  expect(model.bones).toBe(20);
  expect(model.clips.sort()).toEqual([
    "Barrage",
    "Chase",
    "Defeat",
    "Exposed",
    "Hurt",
    "Idle",
  ]);
  expect(model.meshes).toHaveLength(14);
  expect(model.meshes.every((m) => m.textured && m.skinned)).toBe(true);
  await page.waitForFunction(
    () =>
      dcsmcraft.biolizard.audio.track &&
      !dcsmcraft.biolizard.audio.track.paused,
  );
  const joint = await page.evaluate(() =>
    dcsmcraft.biolizard.view.boss.bones.Head.quaternion.toArray(),
  );
  await page.waitForTimeout(400);
  expect(
    await page.evaluate(() =>
      dcsmcraft.biolizard.view.boss.bones.Head.quaternion.toArray(),
    ),
  ).not.toEqual(joint);
  await expect(page.locator("#bio-time")).toHaveText(/\d{2}:\d{2}:\d{2}/);
  await page.waitForFunction(
    () => dcsmcraft.biolizard.session.stage === "chase",
  );
  // Staged clear ground isolates each real device's slide press from boss damage.
  const prepareSlide = () =>
    page.evaluate(() => {
      const s = dcsmcraft.biolizard.session;
      Object.assign(s, {
        stage: "exposed",
        age: 0,
        slide: null,
        slideCooldown: 0,
        previous: {},
        action: "idle",
        projectiles: [],
        volley: null,
      });
      Object.assign(s.player, {
        x: 0,
        z: 30,
        radius: 30,
        angle: 0,
        y: 0,
        vy: 0,
        yaw: Math.PI / 2,
        speed: 0,
      });
      return { x: s.player.x, z: s.player.z };
    });
  const keyboardStart = await prepareSlide();
  await page.keyboard.press("ControlLeft");
  await page.waitForFunction(() => !!dcsmcraft.biolizard.session.slide);
  await page.waitForFunction(
    (p) =>
      Math.hypot(
        dcsmcraft.biolizard.session.player.x - p.x,
        dcsmcraft.biolizard.session.player.z - p.z,
      ) > 2,
    keyboardStart,
  );
  await page.screenshot({ path: output + "/shadow-slide.png" });
  await page.keyboard.down("KeyA");
  await page.waitForTimeout(250);
  expect(
    await page.evaluate(() => dcsmcraft.biolizard.audio.sfx.loops.has("skate")),
  ).toBe(true);
  await page.keyboard.up("KeyA");
  await page.keyboard.press("Space");
  await page.waitForFunction(() => dcsmcraft.biolizard.session.player.y > 0.2);
  await page.screenshot({ path: output + "/shadow-jump.png" });
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-bio=resume]")).toBeVisible();
  const time = await page.evaluate(() => dcsmcraft.biolizard.session.time);
  const pausedMusic = await page.evaluate(
    () => dcsmcraft.biolizard.audio.track.elapsed,
  );
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => dcsmcraft.biolizard.session.time)).toBe(
    time,
  );
  expect(
    await page.evaluate(() => dcsmcraft.biolizard.audio.track.elapsed),
  ).toBe(pausedMusic);
  await page.locator("[data-bio=music]").click();
  expect(await page.evaluate(() => dcsmcraft.settings.biolizardMusic)).toBe(
    false,
  );
  expect(await page.evaluate(() => dcsmcraft.settings.musicEnabled)).toBe(
    false,
  );
  await page.locator("[data-bio=music]").click();
  await page.locator("[data-bio=resume]").click();
  await page.waitForFunction(
    (t) => dcsmcraft.biolizard.audio.track.elapsed > t,
    pausedMusic,
  );
  // A standard PlayStation pad uses the shared mapping and device-aware glyphs.
  await page.evaluate(() => {
    window.bioButtons = Array(18).fill(0);
    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => [
        {
          id: "Sony DualSense 054c",
          connected: true,
          index: 0,
          mapping: "standard",
          axes: [-0.8, 0, 0, 0],
          buttons: window.bioButtons.map((v) => ({ value: v, pressed: !!v })),
        },
      ],
    });
  });
  const angle = await page.evaluate(
    () => dcsmcraft.biolizard.session.player.angle,
  );
  await page.waitForTimeout(200);
  expect(
    await page.evaluate(() => dcsmcraft.biolizard.session.player.angle),
  ).toBeLessThan(angle);
  await expect(page.locator(".bio-controls")).toContainText("×");
  await prepareSlide();
  await page.evaluate(() => {
    bioButtons[1] = 1;
  });
  await page.waitForFunction(() => !!dcsmcraft.biolizard.session.slide);
  await page.evaluate(() => {
    bioButtons[1] = 0;
  });

  await page.evaluate(() => {
    bioButtons[9] = 1;
  });
  await page.waitForFunction(() => dcsmcraft.ui.screen === "biolizard-pause");
  await page.evaluate(() => {
    bioButtons[9] = 0;
  });
  await page.waitForTimeout(80);
  await page.evaluate(() => {
    bioButtons[9] = 1;
  });
  await page.waitForFunction(() => dcsmcraft.ui.screen === "play");
  await page.evaluate(() => {
    bioButtons[9] = 0;
    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => [],
    });
    dcsmcraft.settings.touch.mode = "on";
    dcsmcraft.touch.activate();
  });
  await expect(page.locator("#biolizard-touch")).toBeVisible();
  const touchAngle = await page.evaluate(
    () => dcsmcraft.biolizard.session.player.angle,
  );
  const contact = await page
      .locator("#biolizard-touch [data-key=KeyD]")
      .boundingBox(),
    cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      {
        x: contact.x + contact.width / 2,
        y: contact.y + contact.height / 2,
        id: 7,
      },
    ],
  });
  await page.waitForTimeout(120);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await cdp.detach();
  expect(
    await page.evaluate(() => dcsmcraft.biolizard.session.player.angle),
  ).toBeGreaterThan(touchAngle);
  expect(await page.evaluate(() => dcsmcraft.biolizard.touchKeys.size)).toBe(0);
  await prepareSlide();
  const slideContact = await page
      .locator("#biolizard-touch [data-key=ControlLeft]")
      .boundingBox(),
    slideCDP = await page.context().newCDPSession(page);
  await slideCDP.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      {
        x: slideContact.x + slideContact.width / 2,
        y: slideContact.y + slideContact.height / 2,
        id: 9,
      },
    ],
  });
  await slideCDP.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await slideCDP.detach();
  await page.waitForFunction(() => !!dcsmcraft.biolizard.session.slide);
  expect(await page.evaluate(() => dcsmcraft.biolizard.touchKeys.size)).toBe(0);
  const saved = await page.evaluate(async () => {
    const g = dcsmcraft;
    g.pause();
    await g.save();
    return {
      id: g.id,
      hp: g.biolizard.session.hp,
      age: g.biolizard.session.time,
      musicTime: g.biolizard.audio.track.elapsed,
      player: JSON.stringify(g.player),
      inventory: JSON.stringify(g.inventory.export()),
      tick: g.tickCount,
      time: g.time,
    };
  });
  expect(saved.player).toBe(before.player);
  expect(saved.inventory).toBe(before.inventory);
  expect(saved.tick).toBe(before.tick);
  expect(saved.time).toBe(before.time);
  await page.reload();
  await page.locator("[data-action=load]").first().click();
  await page.waitForFunction(
    () =>
      dcsmcraft.biolizard.active &&
      dcsmcraft.biolizard.view &&
      !dcsmcraft.biolizard.pending,
  );
  await page.waitForFunction(
    () =>
      dcsmcraft.biolizard.audio.track &&
      !dcsmcraft.biolizard.audio.track.paused,
  );
  const resumedMusicOffset = await page.evaluate(
    () => dcsmcraft.biolizard.audio.track.offset,
  );
  await page.keyboard.press("Escape");
  const resumed = await page.evaluate(() => ({
    hp: dcsmcraft.biolizard.session.hp,
    age: dcsmcraft.biolizard.session.time,
    musicTime: dcsmcraft.biolizard.audio.track.elapsed,
    musicOffset: dcsmcraft.biolizard.audio.track.offset,
    xp: dcsmcraft.player.xp,
    diamond: dcsmcraft.inventory.slots[0].count,
  }));
  resumed.musicStartOffset = resumedMusicOffset;
  expect(resumed.hp).toBe(saved.hp);
  expect(resumed.age).toBeGreaterThanOrEqual(saved.age);
  expect(resumed.age - saved.age).toBeLessThan(1);
  expect(Math.abs(resumed.musicStartOffset - saved.musicTime)).toBeLessThan(
    0.01,
  );
  expect(resumed.musicTime).toBeGreaterThanOrEqual(resumed.musicOffset);
  expect(resumed.xp).toBe(92);
  expect(resumed.diamond).toBe(17);
  await page.evaluate(() => {
    window.previousBioTrack = dcsmcraft.biolizard.audio.track;
  });
  await page.locator("[data-bio=retry]").click();
  await page.waitForFunction(
    () =>
      dcsmcraft.biolizard.audio.track &&
      !dcsmcraft.biolizard.audio.track.paused,
  );
  expect(await page.evaluate(() => previousBioTrack.disposed)).toBe(true);
  expect(
    await page.evaluate(() => dcsmcraft.biolizard.audio.track.offset),
  ).toBe(0);
  await page.keyboard.press("Escape");
  await page.locator("[data-bio=return]").click();
  await page.waitForFunction(
    () => !dcsmcraft.biolizard.active && dcsmcraft.ui.screen === "play",
  );
  expect(
    await page.evaluate(() => JSON.stringify(dcsmcraft.inventory.export())),
  ).toBe(before.inventory);
  expect(
    await page.evaluate(() => dcsmcraft.biolizard.record.session),
  ).toBeNull();
  const closing = await page.evaluate(() => ({
    saved: dcsmcraft.biolizard.export(),
    shards: dcsmcraft.biolizard.collapse?.shards.count,
    originals: dcsmcraft.biolizard.rift,
  }));
  expect(closing.saved.rift).toBeNull();
  expect(closing.saved.riftCooldown).toBeGreaterThan(35);
  expect(closing.shards).toBe(112);
  expect(closing.originals).toBeNull();
  await page.waitForFunction(() => dcsmcraft.biolizard.collapse?.age > 0.5);
  expect(await page.evaluate(() => dcsmcraft.biolizard.collapse.burst)).toBe(
    false,
  );
  await page.waitForFunction(() => dcsmcraft.biolizard.collapse?.age > 1.25);
  expect(await page.evaluate(() => dcsmcraft.biolizard.collapse.burst)).toBe(
    true,
  );
  expect(
    await page.evaluate(() => {
      const fx = dcsmcraft.biolizard.audio.sfx;
      return [...fx.voices].some((v) =>
        fx.bank["rift-close"].includes(v.source.buffer),
      );
    }),
  ).toBe(true);
  await page.waitForFunction(() => !dcsmcraft.biolizard.collapse, null, {
    timeout: 15000,
  });
  expect(await page.evaluate(() => dcsmcraft.biolizard.record.rift)).toBeNull();
  expect(errors).toEqual([]);
  writeFileSync(
    output + "/checkpoint-inputs.json",
    JSON.stringify(
      {
        before,
        model,
        saved,
        resumed,
        closing,
        slideInputs: ["keyboard tap", "controller press", "touch tap"],
        errors,
      },
      null,
      2,
    ),
  );
});
test("a full real-time fight completes all six hits through fresh keyboard inputs and restores the Overworld", async ({
  page,
}) => {
  mkdirSync(output, { recursive: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await create(page);
  await enter(page);
  await page.waitForFunction(
    () =>
      dcsmcraft.biolizard.audio.track &&
      !dcsmcraft.biolizard.audio.track.paused,
  );
  const musicStart = await page.evaluate(() => {
    const t = dcsmcraft.biolizard.audio.track;
    return {
      duration: t.duration,
      offset: t.offset,
      loop: t.source.loop,
      loopStart: t.source.loopStart,
      loopEnd: t.source.loopEnd,
      rate: t.source.playbackRate.value,
    };
  });
  expect(musicStart.duration).toBeGreaterThan(205);
  expect(musicStart.duration).toBeLessThan(207);
  expect(musicStart.offset).toBe(0);
  expect(musicStart.loop).toBe(true);
  expect(musicStart.loopStart).toBe(0);
  expect(musicStart.loopEnd).toBe(musicStart.duration);
  expect(musicStart.rate).toBe(1);
  await page.evaluate(() => {
    window.bioLoopProof = null;
    window.bioLoopMonitor = setInterval(() => {
      const t = dcsmcraft.biolizard.audio.track;
      if (t && t.loops >= 1 && !bioLoopProof) {
        bioLoopProof = {
          elapsed: t.elapsed,
          currentTime: t.currentTime,
          loops: t.loops,
          paused: t.paused,
          contextState: t.context.state,
          error: dcsmcraft.biolizard.audio.error,
        };
        clearInterval(bioLoopMonitor);
      }
    }, 25);
  });
  const baseline = await page.evaluate(() => ({
    player: JSON.stringify(dcsmcraft.player),
    inventory: JSON.stringify(dcsmcraft.inventory.export()),
    tick: dcsmcraft.tickCount,
    time: dcsmcraft.time,
  }));
  await page.evaluate((botSource) => {
    const bot = Function("return (" + botSource + ")")();
    let held = new Set(),
      lastAttack = false;
    window.bioSeen = [];
    window.bioEnergy = {
      mouthShots: 0,
      maxBalls: 0,
      slideFrames: 0,
      slideStarts: 0,
    };
    const waves = new Set();
    window.bioDamageLog = [];
    let previousDamage = 0;
    const originalEvent = dcsmcraft.biolizard.audio.event.bind(
      dcsmcraft.biolizard.audio,
    );
    dcsmcraft.biolizard.audio.event = (e) => {
      if (e.type === "damage") {
        const s = dcsmcraft.biolizard.session;
        bioDamageLog.push({
          exact: true,
          cause: e.cause,
          time: s.time,
          stage: s.stage,
          y: s.player.y,
          vy: s.player.vy,
          r: s.player.radius,
          keys: [...held],
          waves: s.projectiles.map((q) => ({
            kind: q.kind,
            high: q.high,
            age: q.age,
            gap: s.player.radius - q.ringRadius,
          })),
        });
      }
      return originalEvent(e);
    };

    const drive = () => {
      const b = dcsmcraft.biolizard,
        s = b.session;
      if (!b.active || !s) return;
      if (s.damage > previousDamage) {
        previousDamage = s.damage;
        bioDamageLog.push({
          time: s.time,
          stage: s.stage,
          action: s.action,
          y: s.player.y,
          vy: s.player.vy,
          r: s.player.radius,
          keys: [...held],
          volley: s.volley,
          waves: s.projectiles.map((q) => ({
            high: q.high,
            age: q.age,
            gap: s.player.radius - q.ringRadius,
          })),
        });
      }
      if (!bioSeen.includes(s.stage)) bioSeen.push(s.stage);
      const targets = b.view?.targetPoint
        ? [{ kind: b.view.targetPoint.kind }]
        : [];
      for (const q of s.projectiles)
        if (q.kind === "mouth") {
          const id = s.cycle + ":" + q.volleyId;
          if (!waves.has(id)) {
            waves.add(id);
            bioEnergy.mouthShots++;
          }
        }
      if (
        s.action === "slide" &&
        s.projectiles.some((q) => q.kind === "mouth" && q.high)
      )
        bioEnergy.slideFrames++;
      const i = bot(s, targets, lastAttack);
      bioEnergy.maxBalls = Math.max(
        bioEnergy.maxBalls,
        s.stage === "barrage" ? s.projectiles.length : 0,
      );
      if (i.slide && !held.has("ControlLeft")) bioEnergy.slideStarts++;
      lastAttack = !!i.attack;
      const next = new Set();
      if (i.x > 0) next.add("KeyD");
      if (i.x < 0) next.add("KeyA");
      if (i.y > 0) next.add("KeyW");
      if (i.y < 0) next.add("KeyS");
      if (i.boost) next.add("ShiftLeft");
      if (i.slide) next.add("ControlLeft");
      if (i.jump) next.add("Space");
      if (i.attack) next.add("KeyX");
      for (const k of held)
        if (!next.has(k))
          window.dispatchEvent(
            new KeyboardEvent("keyup", { code: k, bubbles: true }),
          );
      for (const k of next)
        if (!held.has(k))
          window.dispatchEvent(
            new KeyboardEvent("keydown", { code: k, bubbles: true }),
          );
      held = next;
      window.bioBot = requestAnimationFrame(drive);
    };
    window.bioBot = requestAnimationFrame(drive);
  }, biolizardBotInput.toString());
  await page.waitForFunction(
    () => ["victory", "defeat"].includes(dcsmcraft.biolizard.session.stage),
    null,
    { timeout: 230000 },
  );
  const result = await page.evaluate(() => {
    cancelAnimationFrame(bioBot);
    dcsmcraft.biolizard.keys.clear();
    return {
      frozenPlayer: JSON.stringify(dcsmcraft.player),
      frozenInventory: JSON.stringify(dcsmcraft.inventory.export()),
      frozenTick: dcsmcraft.tickCount,
      frozenTime: dcsmcraft.time,
      stage: dcsmcraft.biolizard.session.stage,
      hits: dcsmcraft.biolizard.session.hits,
      time: dcsmcraft.biolizard.session.time,
      damage: dcsmcraft.biolizard.session.damage,
      seen: bioSeen,
      energy: bioEnergy,
      damageLog: bioDamageLog,
    };
  });
  writeFileSync(
    output + "/fight-observation.json",
    JSON.stringify(result, null, 2),
  );
  expect(result.frozenPlayer).toBe(baseline.player);
  expect(result.frozenInventory).toBe(baseline.inventory);
  expect(result.frozenTick).toBe(baseline.tick);
  expect(result.frozenTime).toBe(baseline.time);
  expect(result.stage).toBe("victory");
  expect(result.hits).toBe(6);
  expect(result.damage).toBe(0);
  expect(result.energy.mouthShots).toBeGreaterThan(0);
  expect(result.energy.maxBalls).toBe(1);
  expect(result.energy.slideFrames).toBeGreaterThan(0);
  expect(result.energy.slideStarts).toBeGreaterThan(0);
  expect(result.time).toBeGreaterThan(90);
  for (const s of ["chase", "barrage", "exposed", "eggs", "gravity"])
    expect(result.seen).toContain(s);
  await page.screenshot({ path: output + "/biolizard-victory.png" });
  await page.waitForFunction(() => dcsmcraft.biolizard.session.age > 5);
  expect(await page.evaluate(() => dcsmcraft.ui.screen)).toBe("play");
  await page.waitForFunction(() => dcsmcraft.ui.screen === "biolizard-result");
  const ending = await page.evaluate(() => ({
    age: dcsmcraft.biolizard.session.age,
    clip: dcsmcraft.biolizard.view.boss.clip,
    duration: dcsmcraft.biolizard.view.boss.actions.get("Defeat").getClip()
      .duration,
    cues: [...dcsmcraft.biolizard.audio.markers],
    core: dcsmcraft.biolizard.view.coreLight.intensity,
  }));
  expect(ending.age).toBeGreaterThan(7.2);
  expect(ending.clip).toBe("Defeat");
  expect(ending.duration).toBeCloseTo(6.5);
  expect(ending.cues).toEqual(["collapse-impact", "machine-stop"]);
  expect(ending.core).toBe(0);
  await page.screenshot({ path: output + "/biolizard-defeat-complete.png" });
  // Let the actual full recording finish in real time. No seeking or clock acceleration.
  await page.waitForFunction(() => !!window.bioLoopProof, null, {
    timeout: 170000,
  });
  const musicEnd = await page.evaluate(() => {
    window.finishedBioTrack = dcsmcraft.biolizard.audio.track;
    return bioLoopProof;
  });
  expect(musicEnd.loops).toBe(1);
  expect(musicEnd.currentTime).toBeLessThan(5);
  expect(musicEnd.paused).toBe(false);
  expect(musicEnd.contextState).toBe("running");
  expect(musicEnd.error).toBeFalsy();
  await page.locator("[data-bio=return]").click();
  await page.waitForFunction(() => !dcsmcraft.biolizard.active);
  expect(
    await page.evaluate(
      () => finishedBioTrack.disposed && finishedBioTrack.paused,
    ),
  ).toBe(true);
  const restored = await page.evaluate(() => ({
    player: JSON.stringify(dcsmcraft.player),
    inventory: JSON.stringify(dcsmcraft.inventory.export()),
    tick: dcsmcraft.tickCount,
    time: dcsmcraft.time,
    completed: dcsmcraft.biolizard.record.completed,
    best: dcsmcraft.biolizard.record.best,
  }));
  expect(JSON.parse(restored.player).health).toBe(
    JSON.parse(baseline.player).health,
  );
  expect(JSON.parse(restored.player).xp).toBe(JSON.parse(baseline.player).xp);
  const rewarded = new Inventory(JSON.parse(baseline.inventory)); rewarded.add({id:"time_stone",count:1});
  expect(JSON.parse(restored.inventory)).toEqual(rewarded.export());
  expect(restored.completed).toBe(1);
  expect(restored.best).toBeCloseTo(result.time);
  expect(errors).toEqual([]);
  writeFileSync(
    output + "/full-fight.json",
    JSON.stringify(
      { baseline, musicStart, result, ending, musicEnd, restored, errors },
      null,
      2,
    ),
  );
});
