import { test, expect } from "@playwright/test";
import { B } from "../../src/data.js";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      "dcsmcraft-settings",
      JSON.stringify({
        graphics: 1,
        renderDistance: 2,
        frameLimit: 20,
        volume: 0.5,
        musicEnabled: false,
        ambientSounds: false,
      }),
    ),
  );
  await page.goto("/");
  await page.waitForFunction(() => window.dcsmcraft?.initialized);
  await page.locator("[data-action=create]").click();
  await page.locator("[name=mode][value=creative]").check();
  await page.locator("[name=difficulty]").selectOption("peaceful");
  await page.locator("[data-action=start-world]").click();
  await page.waitForFunction(() => dcsmcraft.active);
});
async function platform(page) {
  await page.evaluate((B) => {
    const g = dcsmcraft;
    g.pause();
    g.rules.doMobSpawning = false;
    g.giganto.record.config.enabled = false;
    g.giganto.wyvern.record.config.enabled = false;
    g.entities = [];
    for (let x = -20; x <= 20; x++)
      for (let z = -20; z <= 20; z++) {
        g.world.set(x, 199, z, B.stone);
        for (let y = 200; y < 207; y++) g.world.set(x, y, z, B.air);
      }
    Object.assign(g.player, {
      x: 0.5,
      y: 200,
      z: 0.5,
      onGround: true,
      flying: false,
      vx: 0,
      vy: 0,
      vz: 0,
      health: 20,
    });
  }, B);
}
test("pause menu summons separate Titan portals and Lord Verity, preserves rewards and plays smooth cached Foley", async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await platform(page);
  await page.locator("[data-action=encounters]").click();
  await expect(
    page.getByRole("heading", { name: "Summon Encounters", exact: true }),
  ).toBeVisible();
  await expect(page.locator("[data-action=summon-encounter]")).toHaveCount(13);
  await expect(page.locator("[data-encounter=citadel]")).toBeDisabled();
  await page.screenshot({
    path: "test-results/sound-encounters/menu-desktop.png",
  });
  await page.locator("[data-encounter=giganto]").click();
  await page.waitForFunction(() =>
    dcsmcraft.giganto.record.portal?.id.startsWith("giganto:summoned:"),
  );
  await page.waitForFunction(() => !dcsmcraft.ui.summoningEncounter);
  await page.evaluate(() => dcsmcraft.pause());
  await page.locator("[data-action=encounters]").click();
  await page.locator("[data-encounter=wyvern]").click();
  await page.waitForFunction(() =>
    dcsmcraft.giganto.wyvern.record.portal?.id.startsWith("wyvern:summoned:"),
  );
  await page.waitForFunction(() => !dcsmcraft.ui.summoningEncounter);
  const portals = await page.evaluate(() => ({
    a: dcsmcraft.giganto.record.portal,
    b: dcsmcraft.giganto.wyvern.record.portal,
    naturalGiganto: dcsmcraft.giganto.record.config.enabled,
    naturalWyvern: dcsmcraft.giganto.wyvern.record.config.enabled,
  }));
  expect(
    Math.hypot(portals.a.x - portals.b.x, portals.a.z - portals.b.z),
  ).toBeGreaterThanOrEqual(6);
  expect(portals.naturalGiganto).toBe(false);
  expect(portals.naturalWyvern).toBe(false);
  await page.evaluate(() => dcsmcraft.pause());
  const audio = await page.evaluate(async () => {
    const a = dcsmcraft.audio;
    a.unlock();
    const actionLengths = ["step", "land", "mine", "place", "break"].map(
      (action) => a.bank[action + ":stone"][0].length,
    );
    for (const effect of [
      "step",
      "mine",
      "place",
      "break",
      "eat",
      "pickup",
      "equip",
      "swim",
    ])
      a.tone(effect, "stone");
    await new Promise((resolve) => setTimeout(resolve, 900));
    return {
      state: a.context.state,
      active: a.active,
      cutoff: a.effectsOutput.frequency.value,
      actionLengths,
    };
  });
  expect(audio.state).toBe("running");
  expect(audio.cutoff).toBe(16000);
  expect(new Set(audio.actionLengths).size).toBe(5);
  expect(audio.active).toBeLessThan(5);
  await platform(page);
  await page.locator("[data-action=encounters]").click();
  await page.locator("[data-encounter=lord-verity]").click();
  await page.waitForFunction(
    () => dcsmcraft.world.settlements["lord-verity"]?.active,
  );
  await page.waitForFunction(() => !dcsmcraft.ui.summoningEncounter);
  await page.evaluate(() => dcsmcraft.pause());
  await page.locator("[data-action=encounters]").click();
  await expect(page.locator("[data-encounter=giganto]")).toBeDisabled();
  const persistence = await page.evaluate(async () => {
    await dcsmcraft.save();
    const saved = await dcsmcraft.store.load(dcsmcraft.id);
    return JSON.stringify(saved.data).includes("giganto:summoned:");
  });
  expect(persistence).toBe(true);
  expect(errors).toEqual([]);
});
test.describe("touch encounter menu", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  test("all catalog entries remain reachable and guests receive host guidance", async ({
    page,
  }) => {
    test.setTimeout(120000);
    await page.evaluate(() => dcsmcraft.pause());
    await page.locator("[data-action=encounters]").tap();
    await expect(page.locator("[data-action=summon-encounter]")).toHaveCount(
      13,
    );
    const watcher = page.locator("[data-encounter=watcher]");
    await watcher.scrollIntoViewIfNeeded();
    await expect(watcher).toBeInViewport();
    await page.screenshot({
      path: "test-results/sound-encounters/menu-touch.png",
    });
    await page.evaluate(() => {
      dcsmcraft.multiplayer.isGuest = true;
      dcsmcraft.ui.encounters();
    });
    await expect(
      page.locator("[data-action=summon-encounter]:enabled"),
    ).toHaveCount(0);
    await expect(
      page.getByText("The world host can summon encounters.").first(),
    ).toBeVisible();
    await page.evaluate(() => {
      dcsmcraft.multiplayer.isGuest = false;
    });
    await page.locator("[data-action=verity-settings]").tap();
    await expect(page.locator("#verity-music")).toBeVisible();
  });
});
