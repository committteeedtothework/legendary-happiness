import { _electron } from "playwright";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
import { B, makeStack } from "../../src/data.js";
const out = resolve("artifacts/verification-2.37.1/native");
mkdirSync(out, { recursive: true });
const app = await _electron.launch({
  executablePath: resolve("dist/electron/linux-unpacked/electron"),
  args: [
    "--no-sandbox",
    "--ozone-platform=headless",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--proxy-server=http://127.0.0.1:9",
  ],
  env: {
    ...process.env,
    DCSMCRAFT_USER_DATA: mkdtempSync(join(tmpdir(), "dcsm-end-")),
  },
  timeout: 60000,
});
try {
  const page = await app.firstWindow(),
    errors = [],
    external = [];
  await page.setViewportSize({ width: 1440, height: 900 });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (/Shader Error|GL_INVALID|WebGLProgram/.test(m.text()))
      errors.push(m.text());
  });
  page.on("request", (r) => {
    if (/^https?:|^wss?:/.test(r.url())) external.push(r.url());
  });
  const ready = () =>
    page.waitForFunction(() => window.dcsmcraft?.initialized, null, {
      timeout: 120000,
    });
  await ready();
  await page.evaluate(() =>
    localStorage.setItem(
      "dcsmcraft-settings",
      JSON.stringify({
        texturePack: "renewed",
        graphics: 1,
        renderDistance: 2,
        distantTerrain: false,
        frameLimit: 30,
        volume: 0,
        musicEnabled: false,
        verityMusic: "off",
        biolizardMusic: false,
        ambientSounds: false,
      }),
    ),
  );
  await page.reload({ waitUntil: "domcontentloaded", timeout: 180000 });
  await ready();
  await page.locator("[data-action=create]").first().click();
  await page.locator("[name=mode][value=creative]").check();
  await page.locator("[name=difficulty]").selectOption("peaceful");
  await page.locator("[name=seed]").fill("Wildflower");
  await page.locator("[data-action=start-world]").click();
  await page.waitForFunction(() => dcsmcraft.running, null, {
    timeout: 120000,
  });
  await page.evaluate(
    ({ B, sword }) => {
      const g = dcsmcraft;
      g.pause();
      g.rules.doMobSpawning = false;
      g.giganto.record.config.enabled = false;
      g.giganto.wyvern.record.config.enabled = false;
      g.entities = [];
      for (let x = -24; x <= 24; x++)
        for (let z = -24; z <= 24; z++) {
          g.world.set(x, 199, z, B.stone);
          for (let y = 200; y < 205; y++) g.world.set(x, y, z, B.air);
        }
      Object.assign(g.player, {
        x: 0.5,
        y: 200.01,
        z: 0.5,
        onGround: true,
        flying: false,
        vx: 0,
        vy: 0,
        vz: 0,
        health: 20,
        xp: 19,
      });
      g.inventory.slots.fill(null);
      g.inventory.slots[0] = sword;
    },
    { B, sword: makeStack("devin_sword") },
  );
  const before = await page.evaluate(() => ({
    id: dcsmcraft.id,
    inventory: dcsmcraft.inventory.export(),
    xp: dcsmcraft.player.xp,
  }));
  const menu = () => page.evaluate(() => dcsmcraft.ui.encounters());
  const end = async (id) => {
    await page.locator(`[data-end-encounter="${id}"]`).click();
    await page.waitForFunction(() => !dcsmcraft.ui.endingEncounter);
  };
  const summon = async (id) => {
    await menu();
    await page
      .locator(`[data-action="summon-encounter"][data-encounter="${id}"]`)
      .click();
    await page.waitForFunction(() => !dcsmcraft.ui.summoningEncounter);
  };
  await menu();
  assert.equal(await page.locator("[data-action=end-encounter]").count(), 14);
  await summon("wyvern");
  await menu();
  assert.equal(
    await page.locator("[data-end-encounter=wyvern]").isEnabled(),
    true,
  );
  await end("wyvern");
  assert.equal(
    await page.evaluate(() => dcsmcraft.giganto.wyvern.record.portal),
    null,
  );
  await summon("lord-verity");
  await page.waitForFunction(
    () => !!dcsmcraft.world.settlements["lord-verity"]?.active,
  );
  await menu();
  await page
    .locator("[data-end-encounter=lord-verity]")
    .scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(out, "encounter-end-menu.png") });
  await end("lord-verity");
  assert.equal(
    await page.evaluate(
      () => dcsmcraft.world.settlements["lord-verity"].active,
    ),
    null,
  );
  assert.equal(
    await page.evaluate(() => dcsmcraft.player.verityDance),
    undefined,
  );
  await summon("giganto");
  const entered = await page.evaluate(async () => {
    const g = dcsmcraft,
      p = g.giganto.record.portal;
    g.pause();
    Object.assign(g.player, {
      x: p.x + 0.5,
      y: p.y + 0.01,
      z: p.z + 0.5,
      onGround: true,
      flying: false,
      vx: 0,
      vy: 0,
      vz: 0,
    });
    g.ui.play();
    g.running = true;
    g.pointerLockFallback = true;
    g.lockRequested = false;
    g.giganto.nearPortal = true;
    return g.giganto.enter();
  });
  assert.equal(entered, true);
  await page.waitForFunction(
    () => dcsmcraft.giganto.active && !dcsmcraft.giganto.pending,
    null,
    { timeout: 180000 },
  );
  await page.evaluate(() => dcsmcraft.giganto.pauseMenu());
  await page.getByRole("button", { name: "Encounters", exact: true }).click();
  await page.locator("[data-end-encounter=giganto]").scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(out, "titan-end-option.png") });
  // Done must return to the arena's pause menu without dropping into an Overworld menu.
  await page.getByRole("button", { name: "Done", exact: true }).click();
  assert.equal(await page.locator("[data-titan=resume]").count(), 1);
  await page.getByRole("button", { name: "Encounters", exact: true }).click();
  await end("giganto");
  assert.equal(await page.evaluate(() => dcsmcraft.giganto.active), false);
  assert.equal(
    await page.evaluate(() => dcsmcraft.giganto.record.session),
    null,
  );
  assert.deepEqual(
    await page.evaluate(() => dcsmcraft.giganto.record.ledger),
    [],
  );
  assert.deepEqual(
    await page.evaluate(() => dcsmcraft.inventory.export()),
    before.inventory,
  );
  assert.equal(await page.evaluate(() => dcsmcraft.player.xp), before.xp);
  // A fresh anomaly is summoned from normal ground and entered with the actual supplied models.
  await page.evaluate(() => {
    const g = dcsmcraft;
    const s = g.world.findSpawn();
    Object.assign(g.player, s, {
      onGround: true,
      flying: false,
      vx: 0,
      vy: 0,
      vz: 0,
    });
  });
  await summon("biolizard");
  const bio = await page.evaluate(async () => {
    const g = dcsmcraft,
      p = g.biolizard.record.rift;
    g.pause();
    Object.assign(g.player, {
      x: p.x,
      y: p.y + 0.01,
      z: p.z,
      onGround: true,
      flying: false,
      vx: 0,
      vy: 0,
      vz: 0,
    });
    g.ui.play();
    g.running = true;
    g.pointerLockFallback = true;
    g.lockRequested = false;
    g.biolizard.near = true;
    return g.biolizard.enter();
  });
  assert.equal(bio, true);
  await page.waitForFunction(
    () => dcsmcraft.biolizard.active && !dcsmcraft.biolizard.pending,
    null,
    { timeout: 180000 },
  );
  await page.evaluate(() => dcsmcraft.biolizard.pauseMenu());
  // Verify controller confirmation on both the new pause link and the End button.
  await page.evaluate(() => {
    const g = dcsmcraft,
      b = g.biolizard;
    const pad = {
      connected: true,
      id: "Xbox Controller",
      mapping: "standard",
      index: 0,
      timestamp: 1,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({
        pressed: false,
        touched: false,
        value: 0,
      })),
    };
    b.connectedPad = () => pad;
    b.testPad = pad;
    b.padPrevious = {};
    g.ui.overlay.querySelector("[data-action=encounters]").focus();
    pad.buttons[0] = { pressed: true, touched: true, value: 1 };
    b.padInput();
  });
  await page.waitForFunction(() => dcsmcraft.ui.screen === "encounters");
  await page.evaluate(() => {
    const b = dcsmcraft.biolizard;
    b.testPad.buttons[0] = { pressed: false, value: 0 };
    b.padInput();
    dcsmcraft.ui.overlay
      .querySelector("[data-end-encounter=biolizard]")
      .focus();
    b.testPad.buttons[0] = { pressed: true, touched: true, value: 1 };
    b.padInput();
  });
  await page.waitForFunction(
    () => !dcsmcraft.biolizard.active && !dcsmcraft.ui.endingEncounter,
    null,
    { timeout: 120000 },
  );
  assert.equal(
    await page.evaluate(() => dcsmcraft.biolizard.record.completed),
    0,
  );
  assert.equal(
    await page.evaluate(() => dcsmcraft.biolizard.record.session),
    null,
  );
  assert.deepEqual(
    await page.evaluate(() => dcsmcraft.inventory.export()),
    before.inventory,
  );
  await page.evaluate(async () => {
    dcsmcraft.pause();
    await dcsmcraft.save();
  });
  await page.reload({ waitUntil: "domcontentloaded", timeout: 180000 });
  await ready();
  await page.evaluate((id) => dcsmcraft.loadWorld(id), before.id);
  await page.waitForFunction(() => dcsmcraft.running, null, {
    timeout: 120000,
  });
  const restored = await page.evaluate(() => ({
    titan: dcsmcraft.giganto.active,
    bio: dcsmcraft.biolizard.active,
    verity: dcsmcraft.world.settlements["lord-verity"]?.active,
    inventory: dcsmcraft.inventory.export(),
    xp: dcsmcraft.player.xp,
  }));
  assert.equal(restored.titan, false);
  assert.equal(restored.bio, false);
  assert.equal(restored.verity, null);
  assert.deepEqual(restored.inventory, before.inventory);
  assert.equal(restored.xp, before.xp);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  writeFileSync(
    join(out, "encounter-end-native.json"),
    JSON.stringify(
      {
        version: "2.37.1",
        all14MenuEntries: true,
        portalDismissal: true,
        verityCancellation: true,
        actualTitanReturn: true,
        actualBiolizardReturn: true,
        arenaDoneNavigation: true,
        controllerConfirmation: true,
        inventoryAndXPUntouched: true,
        noUnearnedRewards: true,
        saveReload: true,
        offline: true,
        errors,
        externalRequests: external,
        nativeWindowsExecutionTested: false,
      },
      null,
      2,
    ),
  );
  console.log(
    "End Encounter menus, real arena returns, controller, reward preservation and reload passed offline",
  );
} finally {
  await app.close();
}
