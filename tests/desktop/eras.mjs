import { B } from "../../src/data.js";
import { _electron } from "playwright";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
const out = process.env.DCSMCRAFT_VERIFICATION_DIR || "artifacts/verification-2.34.0/desktop";
mkdirSync(out, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), "dcsmcraft-time-native-")),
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
async function machine(era) {
  await page.evaluate(() => {
    const g = dcsmcraft;
    g.lastPlace = -100;
    g.target = {
      x: 3,
      y: 200,
      z: 3,
      id: g.world.get(3, 200, 3),
      normal: { x: 0, y: 0, z: 1 },
      distance: 3,
    };
    g.use();
  });
  await page.locator(`[data-time-era=${era}]`).click();
  await page.waitForFunction(
    (era) =>
      dcsmcraft.running &&
      !dcsmcraft.timeMachine.busy &&
      dcsmcraft.timeMachine.record.era === era,
    era,
    { timeout: 60000 },
  );
}
try {
  await page.evaluate(() => {
    Object.assign(dcsmcraft.settings, {
      graphics: 1,
      renderDistance: 2,
      distantTerrain: false,
      frameLimit: 30,
      volume: 0,
      musicEnabled: false,
      ambientSounds: false,
    });
    dcsmcraft.renderer.applyGraphics();
  });
  await page.locator("[data-action=create]").click();
  await page.locator("[name=seed]").fill("Native timeline");
  await page.locator("[name=mode][value=creative]").check();
  await page.locator("[data-action=start-world]").click();
  await page.waitForFunction(() => dcsmcraft.running);
  await page.evaluate(
    (ids) => {
      const g = dcsmcraft;
      for (let x = 0; x < 12; x++)
        for (let z = 0; z < 12; z++) {
          g.world.set(x, 199, z, 3);
          for (let y = 200; y < 204; y++) g.world.set(x, y, z, 0);
        }
      Object.assign(g.player, {
        x: 3.5,
        y: 200,
        z: 5.5,
        yaw: 0,
        pitch: -0.4,
        onGround: true,
        vx: 0,
        vy: 0,
        vz: 0,
      });
      g.world.set(3, 200, 3, ids.powered);
      g.world.set(6, 200, 6, ids.gold);
      g.inventory.slots[0] = { id: "time_stone", count: 4 };
    },
    { powered: B.powered_time_machine, gold: B.gold_block },
  );
  const present = await page.evaluate(() => dcsmcraft.world.get(6, 200, 6));
  await machine("future");
  await page.evaluate(() => dcsmcraft.world.set(6, 200, 6, 17));
  const saved = await page.evaluate(async () => {
    await dcsmcraft.save();
    return {
      id: dcsmcraft.id,
      era: dcsmcraft.timeMachine.record.era,
      worldEra: dcsmcraft.world.era,
      biome: dcsmcraft.world.terrain(0, 0).biome,
      block: dcsmcraft.world.get(6, 200, 6),
      stones: dcsmcraft.inventory.slots.find((s) => s?.id === "time_stone")
        .count,
    };
  });
  await page.screenshot({ path: out + "/native-future-era.png" });
  await app.close();
  ({ app, page } = await launch());
  await page.evaluate((id) => dcsmcraft.loadWorld(id), saved.id);
  await page.waitForFunction(() => dcsmcraft.running);
  const resumed = await page.evaluate(() => ({
    era: dcsmcraft.timeMachine.record.era,
    worldEra: dcsmcraft.world.era,
    biome: dcsmcraft.world.terrain(0, 0).biome,
    block: dcsmcraft.world.get(6, 200, 6),
    stones: dcsmcraft.inventory.slots.find((s) => s?.id === "time_stone").count,
  }));
  assert.equal(resumed.era, "future");
  assert.equal(resumed.worldEra, "future");
  assert.ok(
    [
      "neon_metropolis",
      "chrome_badlands",
      "reclaimed_gardens",
      "neon_coast",
    ].includes(resumed.biome),
  );
  assert.equal(resumed.block, saved.block);
  assert.equal(resumed.stones, 4);
  await machine("present");
  assert.equal(
    await page.evaluate(() => dcsmcraft.world.get(6, 200, 6)),
    present,
  );
  await machine("future");
  assert.equal(
    await page.evaluate(() => dcsmcraft.world.get(6, 200, 6)),
    saved.block,
  );
  await machine("past");
  assert.equal(await page.evaluate(() => dcsmcraft.world.era), "past");
  assert.ok(
    await page.evaluate(() =>
      [
        "fern_jungle",
        "primordial_wetlands",
        "amber_highlands",
        "volcanic_steppe",
        "prehistoric_coast",
      ].includes(dcsmcraft.world.terrain(0, 0).biome),
    ),
  );
  await machine("future");
  const backup = await page.evaluate(() => dcsmcraft.snapshot());
  assert.equal(backup.timeMachine.era, "future");
  assert.ok(backup.timeMachine.archives.present);
  assert.ok(backup.timeMachine.archives.past);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  writeFileSync(
    out + "/native-eras.json",
    JSON.stringify(
      {
        offline: true,
        eraTerrainSurvivesAppRelaunch: true,
        pastAndFutureGenerationVerified: true,
        saved,
        resumed,
        timelinesSurviveAppRelaunch: true,
        independentBuildsRestored: true,
        backupIncludesTimelines: true,
        inventoryPreserved: true,
        errors,
        external,
        nativeWindowsExecutionTested: false,
      },
      null,
      2,
    ),
  );
  console.log("Offline timeline relaunch and independent builds passed");
} finally {
  await app?.close();
}
