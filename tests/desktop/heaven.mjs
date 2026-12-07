import { _electron } from "playwright";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { B, makeStack } from "../../src/data.js";
const out = resolve("artifacts/verification-2.37.0/native");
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
    DCSMCRAFT_USER_DATA: mkdtempSync(join(tmpdir(), "dcsm-heaven-")),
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
        renderDistance: 3,
        graphics: 2,
        frameLimit: 30,
        volume: 0,
        musicEnabled: false,
        ambientSounds: false,
        distantTerrain: false,
        shadows: true,
        shadowResolution: 1024,
        texturePack: "renewed",
      }),
    ),
  );
  await page.reload({ waitUntil: "domcontentloaded", timeout: 180000 });
  await ready();
  await page.locator("[data-action=create]").first().click();
  await page.locator("[name=seed]").fill("Wildflower");
  await page.locator("[name=difficulty]").selectOption("peaceful");
  await page.locator("[data-action=start-world]").click();
  await page.waitForFunction(() => dcsmcraft.running, null, {
    timeout: 120000,
  });
  await page.evaluate(() => dcsmcraft.pause());
  await page.waitForTimeout(800);
  const before = await page.evaluate(
    ({ B, sword }) => {
      const g = dcsmcraft;
      g.entities = [];
      g.rules.keepInventory = true;
      for (let x = -7; x <= 7; x++)
        for (let z = -7; z <= 11; z++) g.world.set(x, 200, z, B.quartz_block);
      g.world.set(3, 201, 3, B.diamond_block);
      g.inventory.slots.fill(null);
      g.inventory.slots[0] = sword;
      g.player.xp = 17;
      Object.assign(g.player, {
        x: 0.5,
        y: 201.02,
        z: 8.5,
        vx: 0,
        vy: 0,
        vz: 0,
        health: 20,
        hurt: 0,
        yaw: 0,
        pitch: 0.8,
      });
      g.heaven.random = () => 0;
      g.heaven.skyWait = 0;
      g.pointerLockFallback = true;
      g.lockRequested = false;
      g.ui.play();
      g.running = true;
      g.heaven.update(0.01);
      if (!g.heaven.sky)
        throw Error("Open upward sky did not produce a vision");
      g.heaven.sky.age = 4;
      return {
        edits: g.world.exportEdits(),
        inventory: g.inventory.export(),
        timeline: g.timeMachine.export(),
        spawn: g.spawn,
        id: g.id,
      };
    },
    { B, sword: makeStack("devin_sword") },
  );
  await page.waitForFunction(
    () => dcsmcraft.renderer.heavenVisuals.sky.visible,
  );
  await page.screenshot({ path: join(out, "sky-appearance-staged.png") });
  await page.evaluate(() => {
    const g = dcsmcraft;
    g.heaven.sky = null;
    g.heaven.random = () => 0;
    g.player.health = 1;
    g.player.hurt = 0;
    g.damage(999, "verification", true);
  });
  await page.waitForFunction(
    () => dcsmcraft.dimension === "heaven" && dcsmcraft.ui.screen === "heaven",
    null,
    { timeout: 120000 },
  );
  const arrival = await page.evaluate(() => ({
    dimension: dcsmcraft.dimension,
    health: dcsmcraft.player.health,
    xp: dcsmcraft.player.xp,
    inventory: dcsmcraft.inventory.export(),
    edits: dcsmcraft.realms.overworld.world.exportEdits(),
    timeline: dcsmcraft.timeMachine.export(),
    spawn: dcsmcraft.spawn,
  }));
  assert.equal(arrival.health, 20);
  assert.equal(arrival.xp, 17);
  assert.deepEqual(arrival.inventory, before.inventory);
  assert.deepEqual(arrival.edits, before.edits);
  assert.deepEqual(arrival.timeline, before.timeline);
  assert.deepEqual(arrival.spawn, before.spawn);
  await page.screenshot({ path: join(out, "heaven-arrival.png") });
  await page
    .getByRole("button", { name: "Stay and Explore", exact: true })
    .click();
  await page.waitForFunction(() => dcsmcraft.running);
  await page.keyboard.press("KeyQ");
  await page.waitForFunction(() => !dcsmcraft.inventory.slots[0]);
  await page.waitForFunction(
    () => dcsmcraft.inventory.slots[0]?.id === "devin_sword",
  );
  const start = await page.evaluate(() => dcsmcraft.player.z);
  await page.keyboard.down("KeyW");
  await page.waitForTimeout(650);
  await page.keyboard.up("KeyW");
  assert.ok(
    Math.abs((await page.evaluate(() => dcsmcraft.player.z)) - start) > 0.1,
  );
  const safety = await page.evaluate(async () => {
    const g = dcsmcraft,
      id = g.world.get(0, 128, 0);
    g.breakBlock({ x: 0, y: 128, z: 0, id });
    g.world.set(0, 128, 0, 0);
    g.player.hurt = 0;
    g.damage(999, "void", true);
    g.player.y = 20;
    g.heaven.update(0.01);
    let blocked = false;
    try {
      await g.multiplayer.connect({});
    } catch (e) {
      blocked = /Return to the Overworld/.test(e.message);
    }
    return {
      block: g.world.get(0, 128, 0),
      original: id,
      hp: g.player.health,
      y: g.player.y,
      blocked,
    };
  });
  assert.equal(safety.block, safety.original);
  assert.equal(safety.hp, 20);
  assert.ok(safety.y > 120);
  assert.equal(safety.blocked, true);
  await page.evaluate(() => {
    const g = dcsmcraft;
    Object.assign(g.player, {
      x: 14.5,
      y: 129.02,
      z: 24.5,
      yaw: 0.34,
      pitch: 0.08,
      vx: 0,
      vy: 0,
      vz: 0,
    });
    g.pause();
    g.ui.overlay.style.visibility = "hidden";
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(out, "heaven-exploration-staged.png") });
  await page.evaluate(() => {
    const g = dcsmcraft;
    Object.assign(g.player, {
      x: 0.5,
      y: 129.02,
      z: -14.5,
      yaw: 0,
      pitch: -0.05,
    });
  });
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(out, "jesus-original-model.png") });
  await page.evaluate(async () => {
    dcsmcraft.ui.overlay.style.visibility = "";
    await dcsmcraft.save();
  });
  await page.reload({ waitUntil: "domcontentloaded", timeout: 180000 });
  await ready();
  await page.evaluate((id) => dcsmcraft.loadWorld(id), before.id);
  await page.waitForFunction(
    () => dcsmcraft.running && dcsmcraft.dimension === "heaven",
    null,
    { timeout: 120000 },
  );
  const reloaded = await page.evaluate(() => ({
    inventory: dcsmcraft.inventory.export(),
    xp: dcsmcraft.player.xp,
    edits: dcsmcraft.realms.overworld.world.exportEdits(),
    visits: dcsmcraft.heaven.record.visits,
  }));
  assert.deepEqual(reloaded.inventory, before.inventory);
  assert.equal(reloaded.xp, 17);
  assert.deepEqual(reloaded.edits, before.edits);
  assert.equal(reloaded.visits, 1);
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Return to Overworld", exact: true })
    .click();
  await page.waitForFunction(
    () => dcsmcraft.dimension === "overworld" && dcsmcraft.running,
  );
  assert.equal(await page.evaluate(() => dcsmcraft.player.xp), 17);
  assert.deepEqual(
    await page.evaluate(() => dcsmcraft.world.exportEdits()),
    before.edits,
  );
  await page.evaluate(() => {
    const g = dcsmcraft;
    g.rules.keepInventory = false;
    g.heaven.random = () => 0.9;
    g.player.health = 1;
    g.player.hurt = 0;
    g.damage(999, "verification", true);
  });
  await page.waitForFunction(() => dcsmcraft.ui.screen === "death");
  assert.equal(
    await page.evaluate(() => dcsmcraft.heaven.record.pending),
    false,
  );
  assert.equal(await page.evaluate(() => dcsmcraft.inventory.slots[0]), null);
  assert.ok(
    await page.evaluate(() =>
      dcsmcraft.drops.some((x) => x.id === "devin_sword"),
    ),
  );
  await page.getByRole("button", { name: "Respawn", exact: true }).click();
  await page.waitForFunction(() => dcsmcraft.running);
  await page.evaluate(() => {
    const g = dcsmcraft;
    g.inventory.slots[0] = { id: "time_stone", count: 2 };
    g.heaven.random = () => 0;
    g.player.health = 1;
    g.player.hurt = 0;
    g.damage(999, "verification", true);
  });
  await page.waitForFunction(
    () => dcsmcraft.dimension === "heaven" && dcsmcraft.ui.screen === "heaven",
  );
  assert.equal(await page.evaluate(() => dcsmcraft.inventory.slots[0]), null);
  assert.ok(
    await page.evaluate(() =>
      dcsmcraft.realms.overworld.drops.some((x) => x.id === "time_stone"),
    ),
  );
  await page
    .getByRole("button", { name: "Return to Overworld", exact: true })
    .click();
  await page.waitForFunction(
    () => dcsmcraft.running && dcsmcraft.dimension === "overworld",
  );
  await page.evaluate(() => dcsmcraft.save());
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  writeFileSync(
    join(out, "heaven-native.json"),
    JSON.stringify(
      {
        version: "2.37.0",
        forcedHeavenRNGForCoverage: true,
        skyAppearance: true,
        realDeathArrivalAndBothChoices: true,
        walkingAndFallRecovery: true,
        readOnlyPeacefulRealm: true,
        keepInventoryAndXP: true,
        normalDeathDropsRetained: true,
        heavenSaveReloadAndOverworldReturn: true,
        originalWorldTimelineAndSpawnUnchanged: true,
        multiplayerGuard: true,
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
    "Heaven sky/death/exploration/loot/save/reload/return passed offline",
  );
} finally {
  await app.close();
}
