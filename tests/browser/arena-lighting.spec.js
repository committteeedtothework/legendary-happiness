import { test, expect } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const out = "artifacts/verification-2.32.0/lighting";
for (const titan of ["giganto", "wyvern"])
  test(`${titan} contact shading, fitted shadows and graphics isolation`, async ({
    page,
  }) => {
    test.setTimeout(300000);
    mkdirSync(out, { recursive: true });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (/Shader Error|GL_INVALID|WebGLProgram/.test(m.text()))
        errors.push(m.text());
    });
    await page.setViewportSize({ width: 960, height: 600 });
    await page.addInitScript(() =>
      localStorage.setItem(
        "dcsmcraft-settings",
        JSON.stringify({
          graphics: 1,
          renderDistance: 2,
          distantTerrain: false,
          volume: 0,
          musicEnabled: false,
          ambientSounds: false,
          frameLimit: 30,
        }),
      ),
    );
    await page.goto("/");
    await page.waitForFunction(() => window.dcsmcraft?.initialized);
    await page.evaluate(() =>
      dcsmcraft.newWorld({
        name: "Arena lighting",
        seed: "Wildflower",
        mode: "creative",
        difficulty: "peaceful",
      }),
    );
    await page.waitForFunction(() => dcsmcraft.running);
    await page.evaluate((titan) => {
      const g = dcsmcraft,
        e = g.giganto;
      g.running = false;
      for (let x = 0; x <= 10; x++)
        for (let z = 0; z <= 10; z++) {
          g.world.set(x, 199, z, 3);
          for (let y = 200; y < 207; y++) g.world.set(x, y, z, 0);
        }
      Object.assign(g.player, {
        x: 4.5,
        y: 200,
        z: 7,
        yaw: 0,
        pitch: 0,
        onGround: true,
        vx: 0,
        vy: 0,
        vz: 0,
      });
      const r = titan === "wyvern" ? e.wyvern.record : e.record;
      r.config.enabled = true;
      r.cooldownUntil = 0;
      r.portal = {
        id: titan + ":summoned:lighting",
        cell: "lighting",
        x: 4,
        y: 200,
        z: 4,
      };
      e.overworld(0.01);
      g.running = true;
      g.pointerLockFallback = true;
    }, titan);
    await page.keyboard.press("KeyE");
    await page.waitForFunction(
      () =>
        dcsmcraft.giganto.active &&
        !dcsmcraft.giganto.pending &&
        dcsmcraft.giganto.view?.assetsReady,
      null,
      { timeout: 120000 },
    );
    const initial = await page.evaluate((titan) => {
      const g = dcsmcraft,
        e = g.giganto,
        s = e.session;
      g.running = false;
      Object.assign(s.config, {
        graphicsQuality: "balanced",
        postProcessing: true,
        ambientOcclusion: "high",
        shadowQuality: "medium",
        renderScale: 1,
        antialiasing: false,
        liveReflections: false,
        motionBlur: false,
        lighting: true,
        bloomIntensity: 0.15,
        audio: false,
        music: false,
        arenaWeather: "clear",
      });
      Object.assign(s, {
        stage: "traversal",
        time: 20,
        stageTime: 4,
        action: "idle",
        actionTime: 0,
      });
      if (titan === "giganto")
        Object.assign(s.avatar, {
          x: 0,
          y: 0,
          z: 80,
          vx: 0,
          vy: 0,
          vz: 0,
          onGround: true,
        });
      else {
        Object.assign(s.wyvern, { section: "tower", tower: 0, yaw: 0 });
        Object.assign(s.avatar, {
          x: 0,
          y: 0.05,
          z: 150,
          vx: 0,
          vy: 0,
          vz: 0,
          onGround: true,
        });
      }
      const gl = g.renderer.gl;
      return {
        shadow: gl.shadowMap.enabled,
        type: gl.shadowMap.type,
        tone: gl.toneMapping,
        exposure: gl.toneMappingExposure,
        target: gl.getRenderTarget() === null,
        settings: JSON.stringify(g.settings),
      };
    }, titan);
    const lit = await page.evaluate(() => {
      const g = dcsmcraft,
        v = g.giganto.view,
        s = g.giganto.session;
      for (let i = 0; i < 3; i++) v.draw(s, 0.05);
      const a = v.aoPass,
        gl = g.renderer.gl,
        c = v.light.shadow.camera;
      return {
        active: v.aoActive,
        kernel: a.kernel.length,
        strength: a.ssaoMaterial.uniforms.titanAOStrength.value,
        cameraNear: a.ssaoMaterial.uniforms.cameraNear.value,
        cameraFar: a.ssaoMaterial.uniforms.cameraFar.value,
        expectedFar:
          v.camera.far * (s.titan === "wyvern" ? 1 : s.config.titanScale),
        resolution: v.light.shadow.mapSize.x,
        extent: c.right,
        normalBias: v.light.shadow.normalBias,
        shadows: !!v.light.shadow.map,
        restored: {
          shadow: gl.shadowMap.enabled,
          type: gl.shadowMap.type,
          tone: gl.toneMapping,
          exposure: gl.toneMappingExposure,
          target: gl.getRenderTarget() === null,
          settings: JSON.stringify(g.settings),
        },
      };
    });
    expect(lit.active).toBe(true);
    expect(lit.kernel).toBe(32);
    expect(lit.strength).toBeGreaterThan(0.7);
    expect(lit.cameraFar).toBeCloseTo(lit.expectedFar);
    expect(lit.shadows).toBe(true);
    expect(lit.extent).toBeLessThanOrEqual(360);
    expect(lit.normalBias).toBeLessThan(0.12);
    expect(lit.restored).toEqual(initial);
    if (titan === "giganto") {
      const vignette = await page.evaluate(() => {
        const { view, session } = dcsmcraft.giganto;
        const { stage, boosting } = session;
        const speed = session.avatar.vx;
        try {
          session.stage = "combat";
          session.boosting = true;
          session.avatar.vx = 60;
          session.config.motionBlur = true;
          view.draw(session, 0);
          const pass = view.speedVignette;
          return {
            active: pass.enabled,
            sceneSamples: (pass.material.fragmentShader.match(/texture2D\(tDiffuse/g) || []).length,
          };
        } finally {
          session.stage = stage;
          session.boosting = boosting;
          session.avatar.vx = speed;
          session.config.motionBlur = false;
        }
      });
      expect(vignette).toEqual({ active: true, sceneSamples: 1 });
    }
    await page.screenshot({ path: `${out}/${titan}-lit.png` });
    await page.evaluate(() => {
      const e = dcsmcraft.giganto;
      e.view.aoPass.output = 1;
      e.view.draw(e.session, 0);
    });
    await page.screenshot({ path: `${out}/${titan}-ao.png` });
    const off = await page.evaluate(() => {
      const g = dcsmcraft,
        e = g.giganto;
      e.view.aoPass.output = 0;
      e.session.config.ambientOcclusion = "off";
      e.session.config.shadowQuality = "off";
      e.view.draw(e.session, 0);
      return {
        ao: e.view.aoActive,
        shadow: e.view.light.castShadow,
        settings: JSON.stringify(g.settings),
      };
    });
    expect(off.ao).toBe(false);
    expect(off.shadow).toBe(false);
    expect(off.settings).toBe(initial.settings);
    const low = await page.evaluate(() => {
      const e = dcsmcraft.giganto;
      Object.assign(e.session.config, {
        ambientOcclusion: "high",
        graphicsQuality: "low",
      });
      e.view.draw(e.session, 0);
      return e.view.aoActive;
    });
    expect(low).toBe(false);
    await page.evaluate(async () => {
      await dcsmcraft.giganto.exit();
    });
    expect(await page.evaluate(() => dcsmcraft.giganto.active)).toBe(false);
    expect(errors).toEqual([]);
    writeFileSync(
      `${out}/${titan}.json`,
      JSON.stringify({ initial, lit, off, low, errors, staged: true }, null, 2),
    );
  });
