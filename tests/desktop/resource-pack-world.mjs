import { B, makeStack, MOB_INFO } from "../../src/data.js";
import { chromium, _electron } from "playwright";
import { mkdirSync, writeFileSync, appendFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const native = process.env.DCSMCRAFT_NATIVE === "1";
const out = resolve(
  "artifacts/verification-2.36.0",
  native ? "native" : "browser",
);
mkdirSync(out, { recursive: true });
let app;
const args = ["--no-sandbox", "--enable-unsafe-swiftshader"];
const browser = native
  ? null
  : await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
      headless: true,
      args,
    });
if (native)
  app = await _electron.launch({
    executablePath: resolve("dist/electron/linux-unpacked/electron"),
    args: [
      ...args,
      "--ozone-platform=headless",
      "--use-angle=swiftshader",
      "--proxy-server=http://127.0.0.1:9",
    ],
    env: {
      ...process.env,
      DCSMCRAFT_USER_DATA: mkdtempSync(tmpdir() + "/dcsm-resource-pack-"),
    },
    timeout: 60000,
  });
const page = native ? await app.firstWindow() : await browser.newPage(),
  errors = [],
  external = [];
await page.setViewportSize({ width: 1440, height: 900 });
if (native) {
  app
    .process()
    .stderr?.on("data", (data) => appendFileSync(out + "/electron.log", data));
  await page.waitForFunction(() => window.dcsmcraft?.initialized, null, {
    timeout: 120000,
  });
}
if (native)
  page.on("request", (r) => {
    if (/^https?:|^wss?:/.test(r.url())) external.push(r.url());
  });
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (/Shader Error|GL_INVALID|WebGLProgram/.test(m.text()))
    errors.push(m.text());
});
await page.addInitScript(() => {
  if (!localStorage.getItem("dcsmcraft-settings"))
    localStorage.setItem(
      "dcsmcraft-settings",
      JSON.stringify({
        texturePack: "renewed",
        renderDistance: 3,
        graphics: 2,
        frameLimit: 30,
        volume: 0,
        musicEnabled: false,
        ambientSounds: false,
        shadows: true,
        shadowResolution: 1024,
        distantTerrain: false,
      }),
    );
});
try {
  if (native)
    await page.reload({ waitUntil: "domcontentloaded", timeout: 180000 });
  else
    await page.goto(
      process.env.DCSMCRAFT_TEST_URL || "http://127.0.0.1:5181/",
      { waitUntil: "domcontentloaded", timeout: 180000 },
    );
  await page.waitForFunction(() => window.dcsmcraft?.initialized, null, {
    timeout: 120000,
  });
  assert.equal(
    await page.evaluate(() => dcsmcraft.settings.texturePack),
    "voxel",
  );
  await page.locator("[data-action=create]").first().click();
  await page.locator("[name=seed]").fill("Main-game resource pack");
  await page.locator("[name=mode][value=creative]").check();
  await page.locator("[data-action=start-world]").click();
  await page.waitForFunction(() => dcsmcraft.running, null, {
    timeout: 120000,
  });
  await page.waitForTimeout(1600);
  await page.screenshot({ path: out + "/voxel-natural-world.png" });
  await page.evaluate(
    ({ B, swords, health }) => {
      const g = dcsmcraft;
      g.pause();
      g.entities = [];
      g.drops = [];
      g.time = 6000;
      for (let x = -7; x <= 7; x++)
        for (let z = -7; z <= 7; z++)
          g.world.set(x, 199, z, z % 3 === 0 ? B.planks : B.stone);
      for (const [x, z, id] of [
        [-5, 0, B.crafting_table],
        [-3, 0, B.furnace],
        [3, 0, B.chest],
        [5, 0, B.log],
        [5, 1, B.leaves],
      ])
        g.world.set(x, 200, z, id);
      g.world.set(4, 200, 4, B.diamond_block);
      g.inventory.slots[0] = swords[0];
      g.inventory.slots[1] = swords[1];
      g.inventory.selected = 0;
      for (const [type, x, z, id] of [
        ["cow", -2, 3, "core-cow"],
        ["villager", 1, 2, "core-villager"],
        ["polar_bear", -4, 4, "core-bear"],
        ["watcher", 4, 5, "protected-watcher"],
        ["triceratops", 2, 6, "protected-dino"],
      ]) {
        const e = {
          id,
          type,
          x: x + 0.5,
          y: 200,
          z: z + 0.5,
          vx: 0,
          vy: 0,
          vz: 0,
          onGround: true,
          hp: health[type],
          yaw: 0,
          age: 0,
          attack: 0,
          hurt: 0,
          turn: 0,
          dir: 0,
          speed: 0,
        };
        g.entities.push(e);
      }
      Object.assign(g.player, {
        x: 0.5,
        y: 201.4,
        z: -8.5,
        yaw: Math.PI,
        pitch: 0.17,
        vx: 0,
        vy: 0,
        vz: 0,
        flying: true,
        onGround: false,
      });
      g.renderer.lastChunk = undefined;
    },
    {
      B,
      swords: [makeStack("diamond_sword"), makeStack("devin_sword")],
      health: Object.fromEntries(
        Object.entries(MOB_INFO).map(([k, v]) => [k, v.health || 20]),
      ),
    },
  );
  await page.waitForFunction(
    () => dcsmcraft.renderer.mobMeshes.has("core-cow"),
    null,
    { timeout: 60000 },
  );
  const state = () =>
    page.evaluate(() => {
      const g = dcsmcraft;
      return {
        edits: g.world.exportEdits(),
        inventory: g.inventory.export(),
        timeMachine: g.timeMachine.export(),
        generation: g.world.generationVersion,
        rules: g.rules,
        entities: g.entities.map(({ id, type, hp, x, y, z }) => ({
          id,
          type,
          hp,
          x,
          y,
          z,
        })),
      };
    });
  const before = await state(),
    customModelUUID = await page.evaluate(
      () => dcsmcraft.renderer.mobMeshes.get("protected-watcher").uuid,
    );
  for (const pack of ["voxel", "legacy", "voxel", "legacy"]) {
    await page.evaluate(() => dcsmcraft.ui.videoSettings());
    await page.locator("[data-preference=texturePack]").selectOption(pack);
    await page.waitForFunction(
      (p) => dcsmcraft.renderer.appliedPack === p,
      pack,
    );
    await page.waitForFunction(
      () => dcsmcraft.renderer.mobMeshes.has("core-cow"),
      null,
      { timeout: 60000 },
    );
    await page.waitForTimeout(700);
    assert.deepEqual(
      await state(),
      before,
      "Pack switching changed world data",
    );
    const style = await page.evaluate(() => ({
      core: dcsmcraft.renderer.mobMeshes.get("core-cow").userData.resourcePack,
      custom:
        dcsmcraft.renderer.mobMeshes.get("protected-watcher").userData
          .resourcePack,
      customUUID: dcsmcraft.renderer.mobMeshes.get("protected-watcher").uuid,
    }));
    assert.equal(style.core, pack === "voxel" ? "voxel" : undefined);
    assert.equal(style.custom, undefined);
    assert.equal(style.customUUID, customModelUUID);
    await page.evaluate(
      () => (dcsmcraft.ui.overlay.style.visibility = "hidden"),
    );
    await page.screenshot({ path: out + "/" + pack + "-main-game.png" });
    await page.evaluate(() => (dcsmcraft.ui.overlay.style.visibility = ""));
  }
  await page.screenshot({ path: out + "/resource-pack-menu.png" });
  const saved = await page.evaluate(async () => {
    const g = dcsmcraft;
    await g.save();
    if (g.saving && typeof g.saving.then === "function") await g.saving;
    return { id: g.id, block: g.world.get(4, 200, 4) };
  });
  await page.reload();
  await page.waitForFunction(() => dcsmcraft?.initialized, null, {
    timeout: 120000,
  });
  assert.equal(
    await page.evaluate(() => dcsmcraft.settings.texturePack),
    "legacy",
  );
  await page.evaluate((id) => dcsmcraft.loadWorld(id), saved.id);
  await page.waitForFunction(() => dcsmcraft.running, null, {
    timeout: 120000,
  });
  assert.equal(
    await page.evaluate(() => dcsmcraft.world.get(4, 200, 4)),
    saved.block,
  );
  assert.equal(
    await page.evaluate(() => dcsmcraft.inventory.slots[1].id),
    "devin_sword",
  );
  assert.deepEqual(errors, []);
  if (native) assert.deepEqual(external, []);
  writeFileSync(
    out + "/resource-pack-world.json",
    JSON.stringify(
      {
        runtime: native ? "electron" : "browser",
        offline: native,
        externalRequests: external,
        defaultMigratesOnce: true,
        realMenuSwitching: true,
        standardModelsRebuilt: true,
        customModelsProtected: true,
        editsInventoryTimelinesRulesAndEntitiesUnchanged: true,
        legacyChoicePersistsAcrossReload: true,
        savedEditsAndCustomWeaponSurviveReload: true,
        errors,
      },
      null,
      2,
    ),
  );
  console.log(
    "Live pack switching, protected custom models, unchanged worlds and durable Legacy reload passed",
  );
} finally {
  if (native) await app.close();
  else await browser.close();
}
