import { _electron } from "playwright";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
const out =
  process.env.DCSMCRAFT_DESKTOP_ARTIFACTS ||
  "artifacts/verification-2.32.0/desktop";
mkdirSync(out, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), "dcsmcraft-shadow-native-")),
  errors = [],
  external = [];
async function launch() {
  const app = await _electron.launch({
    executablePath: resolve("dist/electron/linux-unpacked/electron"),
    args: [
      "--no-sandbox",
      "--disable-background-networking",
      "--proxy-server=http://127.0.0.1:9",
      "--ozone-platform=headless",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
    env: {
      ...process.env,
      DCSMCRAFT_USER_DATA: profile,
      XDG_CACHE_HOME: profile + "/cache",
    },
    timeout: 30000,
  });
  const page = await app.firstWindow();
  await page.setViewportSize({ width: 1280, height: 800 });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (/^https?:|^wss?:/.test(r.url())) external.push(r.url());
  });
  await page.waitForFunction(() => window.dcsmcraft?.initialized, null, {
    timeout: 60000,
  });
  return { app, page };
}
let { app, page } = await launch();
try {
  await page.evaluate(() => {
    Object.assign(dcsmcraft.settings, {
      graphics: 1,
      renderDistance: 2,
      frameLimit: 30,
      volume: 0.12,
      musicVolume: 0.2,
      musicEnabled: true,
      ambientSounds: false,
    });
    dcsmcraft.renderer.applyGraphics();
    dcsmcraft.ui.saveSettings();
  });
  await page.locator("[data-action=create]").click();
  await page.locator("[name=seed]").fill("Wildflower");
  await page.locator("[name=mode][value=creative]").check();
  await page.locator("[name=difficulty]").selectOption("peaceful");
  await page.locator("[data-action=start-world]").click();
  await page.waitForFunction(() => dcsmcraft.active && dcsmcraft.running);
  const rift = await page.evaluate(() => {
    const g = dcsmcraft;
    g.player.xp = 143;
    g.inventory.slots[0] = { id: "emerald", count: 19 };
    if (!g.biolizard.summonRift()) throw Error("No safe anomaly");
    return g.biolizard.record.rift;
  });
  await page.evaluate((p) => {
    Object.assign(dcsmcraft.player, {
      x: p.x,
      y: p.y,
      z: p.z + 2.5,
      onGround: true,
      vx: 0,
      vy: 0,
      vz: 0,
    });
    dcsmcraft.biolizard.overworld(0.1);
  }, rift);
  await page.keyboard.press("KeyE");
  await page.waitForFunction(
    () =>
      dcsmcraft.biolizard.active &&
      dcsmcraft.biolizard.view &&
      !dcsmcraft.biolizard.pending,
    null,
    { timeout: 30000 },
  );
  const model = await page.evaluate(() => {
    const v = dcsmcraft.biolizard.view,
      maps = [];
    v.avatar.model.traverse((o) => {
      if (o.isMesh)
        for (const m of Array.isArray(o.material) ? o.material : [o.material])
          maps.push({ name: m.name, textured: !!m.map });
    });
    const bossMaps = [];
    v.boss.model.traverse((o) => {
      if (o.isMesh) bossMaps.push(!!o.material.map);
    });
    return {
      bones: Object.keys(v.avatar.bones).length,
      maps,
      bossBones: Object.keys(v.boss.bones).length,
      bossClips: [...v.boss.actions.keys()],
      bossMaps,
    };
  });
  assert.equal(model.bones, 189);
  assert.equal(model.bossBones, 20);
  assert.equal(model.bossClips.length, 6);
  assert.equal(model.bossMaps.length, 14);
  assert.ok(model.bossMaps.every(Boolean));
  await page.waitForFunction(
    () =>
      dcsmcraft.biolizard.audio.track &&
      !dcsmcraft.biolizard.audio.track.paused,
  );
  const music = await page.evaluate(() => {
    const t = dcsmcraft.biolizard.audio.track;
    return {
      duration: t.duration,
      offset: t.offset,
      loopEnd: t.source.loopEnd,
      rate: t.source.playbackRate.value,
    };
  });
  assert.ok(music.duration > 205 && music.duration < 207);
  assert.equal(music.offset, 0);
  assert.equal(music.loopEnd, music.duration);
  assert.equal(music.rate, 1);
  assert.ok(
    model.maps.every((m) => m.textured),
    JSON.stringify(model),
  );
  await page.waitForFunction(
    () => dcsmcraft.biolizard.session.stage === "chase",
  );
  await page.keyboard.down("KeyA");
  await page.waitForTimeout(220);
  await page.keyboard.up("KeyA");
  await page.keyboard.press("Space");
  await page.waitForFunction(() => dcsmcraft.biolizard.session.player.y > 0.3);
  await page.screenshot({ path: out + "/native-shadow.png", timeout: 30000 });
  const frozen = await page.evaluate(() => ({
    player: JSON.stringify(dcsmcraft.player),
    inventory: JSON.stringify(dcsmcraft.inventory.export()),
    tick: dcsmcraft.tickCount,
    time: dcsmcraft.time,
  }));
  await page.keyboard.press("Escape");
  const saved = await page.evaluate(async () => {
    await dcsmcraft.save();
    return {
      id: dcsmcraft.id,
      hp: dcsmcraft.biolizard.session.hp,
      time: dcsmcraft.biolizard.session.time,
      phase: dcsmcraft.biolizard.session.stage,
      musicTime: dcsmcraft.biolizard.audio.track.elapsed,
    };
  });
  await page.locator("[data-bio=quit]").click();
  await page.waitForFunction(
    () => !dcsmcraft.active && dcsmcraft.ui.screen === "title",
  );
  await app.close();
  ({ app, page } = await launch());
  await page.locator("[data-action=load]").first().click();
  await page.waitForFunction(
    () =>
      dcsmcraft.biolizard.active &&
      dcsmcraft.biolizard.view &&
      !dcsmcraft.biolizard.pending,
    null,
    { timeout: 30000 },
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
    musicTime: dcsmcraft.biolizard.audio.track.elapsed,
    musicOffset: dcsmcraft.biolizard.audio.track.offset,
    hp: dcsmcraft.biolizard.session.hp,
    time: dcsmcraft.biolizard.session.time,
    phase: dcsmcraft.biolizard.session.stage,
    player: JSON.stringify(dcsmcraft.player),
    inventory: JSON.stringify(dcsmcraft.inventory.export()),
    tick: dcsmcraft.tickCount,
    worldTime: dcsmcraft.time,
  }));
  resumed.musicStartOffset = resumedMusicOffset;
  assert.equal(resumed.hp, saved.hp);
  assert.ok(
    Math.abs(resumed.musicStartOffset - saved.musicTime) < 0.01 &&
      resumed.musicTime >= resumed.musicStartOffset,
    JSON.stringify({ saved, resumed }),
  );
  assert.ok(resumed.time >= saved.time && resumed.time - saved.time < 1);
  assert.equal(resumed.player, frozen.player);
  assert.equal(resumed.inventory, frozen.inventory);
  assert.equal(resumed.tick, frozen.tick);
  assert.equal(resumed.worldTime, frozen.time);
  await page.locator("[data-bio=return]").click();
  await page.waitForFunction(
    () => !dcsmcraft.biolizard.active && dcsmcraft.ui.screen === "play",
  );
  assert.equal(await page.evaluate(() => dcsmcraft.player.xp), 143);
  assert.equal(
    await page.evaluate(() => dcsmcraft.inventory.slots[0].count),
    19,
  );
  await page.keyboard.press("Escape");
  await page.locator("[data-action=world-tools]").click();
  const backupPath = join(profile, "shadow-world-backup.json");
  await app.evaluate(({ BrowserWindow }, path) => {
    globalThis.__shadowBackup = "pending";
    BrowserWindow.getAllWindows()[0].webContents.session.once(
      "will-download",
      (_event, item) => {
        item.setSavePath(path);
        item.once("done", (_event, state) => {
          globalThis.__shadowBackup = state;
        });
      },
    );
  }, backupPath);
  await page.locator("[data-action=backup-current]").click();
  for (
    let i = 0;
    i < 100 &&
    (await app.evaluate(() => globalThis.__shadowBackup)) === "pending";
    i++
  )
    await page.waitForTimeout(100);
  assert.equal(
    await app.evaluate(() => globalThis.__shadowBackup),
    "completed",
  );
  const { readFile } = await import("node:fs/promises");
  const data = JSON.parse(await readFile(backupPath, "utf8"));
  assert.equal(data.player.xp, 143);
  assert.equal(data.biolizard.session, null);
  assert.equal(data.biolizard.rift, null);
  assert.ok(data.biolizard.riftCooldown > 30);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  const report = {
    offline: true,
    model,
    music,
    saved,
    resumed,
    checkpointSurvivesAppRelaunch: true,
    overworldFrozen: true,
    inventoryPreserved: true,
    backupIncludesAnomaly: true,
    riftClosesPersistently: true,
    errors,
    external,
    nativeWindowsExecutionTested: false,
  };
  writeFileSync(
    out + "/native-shadow.json",
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(
    "Packaged offline Shadow textures, input, pause, save/quit, relaunch, checkpoint, return and backup passed.",
  );
} catch (error) {
  try {
    writeFileSync(
      out + "/failure.json",
      JSON.stringify({ message: error.message, errors, external }, null, 2),
    );
    await page.screenshot({ path: out + "/failure.png", timeout: 30000 });
  } catch {}
  throw error;
} finally {
  await app.close();
}
