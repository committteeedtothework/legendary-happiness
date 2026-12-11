import { test, expect } from "@playwright/test";

test.setTimeout(180000);

test("creation and reopening draw the entire selected terrain plan before gameplay", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && message.text().includes("WebGLProgram")) errors.push(message.text());
  });
  await page.addInitScript(() => localStorage.setItem("dcsmcraft-settings", JSON.stringify({
    renderDistance: 6, graphics: 1, distantDetail: 4, musicEnabled: false, frameLimit: 30,
  })));
  await page.goto("/");
  await page.waitForFunction(() => window.dcsmcraft?.initialized);
  await page.evaluate(() => {
    const game = window.dcsmcraft;
    const present = game.ui.play.bind(game.ui);
    window.terrainEntries = [];
    game.ui.play = () => {
      const r = game.renderer;
      const progress = document.querySelector(".world-loading progress");
      if (!progress) return present();
      window.terrainEntries.push({
        progress: progress?.value,
        jobs: r.jobs.size,
        extent: r.plan.filter((e) => e.horizon).length,
        missing: r.plan.filter((e) => {
          const mesh = r.meshes.get(e.key);
          return (!mesh || mesh.userData.preview) &&
            !e.coveredBy?.every((key) => r.meshes.has(key));
        }).length,
        drawn: r.gl.info.render.calls > 0,
      });
      present();
    };
  });
  await page.getByRole("button", { name: "Create New World", exact: true }).click();
  await page.locator("[name=seed]").fill("Wildflower");
  await page.getByRole("button", { name: "Create New World", exact: true }).click();
  const progress = page.getByRole("progressbar", { name: "Terrain ready" });
  await expect(progress).toBeVisible();
  expect(await page.evaluate(() => !dcsmcraft.running)).toBe(true);
  await page.keyboard.press("Escape");
  await expect(progress).toBeVisible();
  await page.waitForFunction(() => dcsmcraft.running && dcsmcraft.ui.screen === "play");
  await page.evaluate(async () => {
    const game = dcsmcraft;
    const id = game.id;
    game.player.xp = 37;
    await game.quit();
    await game.loadWorld(id);
  });
  const result = await page.evaluate(() => ({ entries: window.terrainEntries, xp: dcsmcraft.player.xp }));
  expect(result.xp).toBe(37);
  expect(result.entries).toHaveLength(2);
  for (const entry of result.entries) {
    expect(entry).toMatchObject({ progress: 100, jobs: 0, missing: 0, drawn: true });
    expect(entry.extent).toBeGreaterThan(8);
  }
  expect(errors).toEqual([]);
});
