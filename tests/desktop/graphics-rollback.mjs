import { _electron } from "playwright";
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
import { B, makeStack } from "../../src/data.js";
const seed = process.argv.includes("--seed"),
  out = resolve("artifacts/verification-2.36.1"),
  fixtureFile = join(out, "existing-2.36.0-world.json");
mkdirSync(out, { recursive: true });
let fixture = seed
  ? { profile: mkdtempSync(join(tmpdir(), "dcsm-graphics-rollback-")) }
  : JSON.parse(readFileSync(fixtureFile));
assert.equal(
  JSON.parse(readFileSync("dist/electron/build.json")).version,
  seed ? "2.36.0" : "2.36.1",
);
const app = await _electron.launch({
  executablePath: resolve("dist/electron/linux-unpacked/electron"),
  args: [
    "--no-sandbox",
    "--ozone-platform=headless",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--proxy-server=http://127.0.0.1:9",
  ],
  env: { ...process.env, DCSMCRAFT_USER_DATA: fixture.profile },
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
  await page.waitForFunction(() => window.dcsmcraft?.initialized, null, {
    timeout: 120000,
  });
  const reload = async () => {
    await page.reload({ waitUntil: "domcontentloaded", timeout: 180000 });
    await page.waitForFunction(() => window.dcsmcraft?.initialized, null, {
      timeout: 120000,
    });
  };
  const snapshot = () =>
    page.evaluate(() => {
      const g = dcsmcraft;
      return {
        edits: g.world.exportEdits(),
        inventory: g.inventory.export(),
        timeMachine: g.timeMachine.export(),
        generation: g.world.generationVersion,
        rules: g.rules,
      };
    });
  if (seed) {
    await page.evaluate(() =>
      localStorage.setItem(
        "dcsmcraft-settings",
        JSON.stringify({
          texturePack: "voxel",
          resourcePackRevision: 236,
          renderDistance: 2,
          graphics: 1,
          frameLimit: 30,
          volume: 0,
          musicEnabled: false,
          distantTerrain: false,
        }),
      ),
    );
    await reload();
    assert.equal(
      await page.evaluate(() => dcsmcraft.settings.texturePack),
      "voxel",
    );
    await page.locator("[data-action=create]").first().click();
    await page.locator("[name=seed]").fill("Existing 2.36 world");
    await page.locator("[name=mode][value=creative]").check();
    await page.locator("[data-action=start-world]").click();
    await page.waitForFunction(() => dcsmcraft.running, null, {
      timeout: 120000,
    });
    await page.evaluate(
      async ({ B, sword }) => {
        const g = dcsmcraft;
        g.pause();
        g.entities = [];
        g.world.set(4, 200, 4, B.diamond_block);
        g.world.set(5, 200, 4, B.powered_time_machine);
        g.inventory.slots[0] = sword;
        g.inventory.slots[1] = { id: "time_stone", count: 3 };
        Object.assign(g.player, {
          x: 4.5,
          y: 202,
          z: 4.5,
          vx: 0,
          vy: 0,
          vz: 0,
          flying: true,
        });
        await g.save();
      },
      { B, sword: makeStack("devin_sword") },
    );
    fixture.id = await page.evaluate(() => dcsmcraft.id);
    fixture.before = await snapshot();
    fixture.createdBy = "published 2.36.0 packaged Electron";
    writeFileSync(fixtureFile, JSON.stringify(fixture, null, 2));
    console.log(
      "Created durable world with the published 2.36.0 voxel application",
    );
  } else {
    assert.equal(
      await page.evaluate(() => dcsmcraft.settings.texturePack),
      "renewed",
    );
    await page.evaluate(async (id) => {
      await dcsmcraft.loadWorld(id);
      dcsmcraft.pause();
    }, fixture.id);
    await page.waitForFunction(() => dcsmcraft.active, null, {
      timeout: 120000,
    });
    assert.deepEqual(
      await snapshot(),
      fixture.before,
      "The rollback changed the saved world",
    );
    await page.evaluate(() => dcsmcraft.ui.videoSettings());
    assert.deepEqual(
      await page
        .locator("[data-preference=texturePack] option")
        .evaluateAll((a) => a.map((x) => x.value)),
      ["renewed", "soft", "classic", "supplied"],
    );
    for (const pack of ["soft", "classic", "supplied", "renewed"]) {
      await page.locator("[data-preference=texturePack]").selectOption(pack);
      assert.equal(
        await page.evaluate(() => dcsmcraft.settings.texturePack),
        pack,
      );
      assert.deepEqual(await snapshot(), fixture.before);
    }
    await page
      .locator("[data-preference=texturePack]")
      .scrollIntoViewIfNeeded();
    await page.screenshot({
      path: join(out, "restored-texture-pack-menu.png"),
    });
    await page.evaluate(() => dcsmcraft.save());
    for (const [stored, expected] of [
      ["voxel", "renewed"],
      ["legacy", "renewed"],
      ["soft", "soft"],
      ["classic", "classic"],
      ["supplied", "supplied"],
      ["renewed", "renewed"],
    ]) {
      await page.evaluate((pack) => {
        const s = JSON.parse(localStorage.getItem("dcsmcraft-settings"));
        s.texturePack = pack;
        s.resourcePackRevision = 236;
        localStorage.setItem("dcsmcraft-settings", JSON.stringify(s));
      }, stored);
      await reload();
      assert.equal(
        await page.evaluate(() => dcsmcraft.settings.texturePack),
        expected,
        "Saved preference " + stored,
      );
    }
    await page.evaluate(async (id) => {
      await dcsmcraft.loadWorld(id);
      dcsmcraft.pause();
    }, fixture.id);
    assert.deepEqual(
      await snapshot(),
      fixture.before,
      "The resaved world changed on reload",
    );
    await page.evaluate(() => {
      dcsmcraft.ui.overlay.style.visibility = "hidden";
    });
    await page.screenshot({ path: join(out, "restored-world.png") });
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    const report = {
      version: "2.36.1",
      loadedActual236World: true,
      worldInventoryTimelinesRulesAndGenerationUnchanged: true,
      removedVoxelAndLegacyOptions: true,
      removedPreferencesFallBackToRenewed: true,
      allOriginalPreferencesPersist: true,
      resaveAndReloadPassed: true,
      offline: true,
      externalRequests: external,
      errors,
      nativeWindowsExecutionTested: false,
    };
    writeFileSync(
      join(out, "rollback-native.json"),
      JSON.stringify(report, null, 2),
    );
    console.log(
      "Existing 2.36 world, removed options, preference fallback and save/reload passed offline",
    );
  }
} finally {
  await app.close();
}
