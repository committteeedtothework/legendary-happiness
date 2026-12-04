import { test, expect } from "@playwright/test";
import { B } from "../../src/data.js";
import { mkdirSync, writeFileSync } from "node:fs";

test("Save World, safe repeated loads, searchable worlds and stale-list protection work in the real menus", async ({
  page,
}) => {
  test.setTimeout(240000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() =>
    localStorage.setItem(
      "dcsmcraft-settings",
      JSON.stringify({
        graphics: 1,
        renderDistance: 2,
        frameLimit: 20,
        volume: 0,
        musicEnabled: false,
        ambientSounds: false,
      }),
    ),
  );
  await page.goto("/");
  await page.waitForFunction(() => window.dcsmcraft?.initialized);
  await page.locator("[data-action=create]").click();
  await page.locator("[name=name]").fill("QOL Main");
  await page.locator("[name=seed]").fill("Birch");
  await page.locator("[name=mode][value=creative]").check();
  await page.locator("[name=difficulty]").selectOption("peaceful");
  await page.locator("[data-action=start-world]").click();
  await page.waitForFunction(() => dcsmcraft.active);
  await page.evaluate((gold) => {
    const g = dcsmcraft;
    g.pause();
    g.rules.doMobSpawning = false;
    g.world.set(3, 189, 3, gold);
    g.player.xp = 85;
  }, B.gold_block);
  await page.locator("[data-action=save-current]").click();
  await page.waitForFunction(
    () =>
      !dcsmcraft.ui.manualSave && dcsmcraft.saveOutcome?.status === "durable",
  );
  const saved = await page.evaluate(async () => {
    const data = (await dcsmcraft.store.load(dcsmcraft.id)).data;
    return {
      xp: data.player.xp,
      block: data.edits["3,189,3"],
      paused: !dcsmcraft.running,
    };
  });
  expect(saved).toEqual({ xp: 85, block: B.gold_block, paused: true });

  const loading = await page.evaluate(async () => {
    const g = dcsmcraft,
      original = g.store.load.bind(g.store),
      id = g.id;
    let reads = 0,
      release;
    g.store.load = (world) => {
      reads++;
      return new Promise((resolve) => {
        release = () => original(world).then(resolve);
      });
    };
    const first = g.loadWorld(id),
      repeated = g.loadWorld("another-world");
    await Promise.resolve();
    g.resume();
    const pausedDuringLoad = !g.running;
    g.ui.back();
    const stayedInLoading = g.ui.screen === "loading";
    release();
    await first;
    g.store.load = original;
    g.pause();
    return {
      reads,
      shared: first === repeated,
      pausedDuringLoad,
      stayedInLoading,
      correctWorld: g.id === id,
    };
  });
  expect(loading).toEqual({
    reads: 1,
    shared: true,
    pausedDuringLoad: true,
    stayedInLoading: true,
    correctWorld: true,
  });
  await page.evaluate(async () => {
    const g = dcsmcraft,
      data = g.snapshot();
    await g.store.save({
      ...data,
      id: "qol-alpha-2",
      name: "Alpha 2",
      seed: "Birch",
    });
    await g.store.save({
      ...data,
      id: "qol-alpha-10",
      name: "Alpha 10",
      seed: "Amber",
    });
  });
  await page.locator("[data-action=quit]").click();
  await page.waitForFunction(() => !dcsmcraft.active);
  await page.locator("[data-action=worlds]").click();
  await expect(page.locator(".world-row")).toHaveCount(3);
  await page.locator("#world-search").fill("alpha");
  await page.locator("#world-sort").selectOption("name");
  await expect(page.locator(".world-details h3")).toHaveText([
    "Alpha 2",
    "Alpha 10",
  ]);
  await page.locator("#world-search").fill("AMBER");
  await expect(page.locator(".world-details h3")).toHaveText(["Alpha 10"]);
  await page.locator("#world-search").fill("missing world");
  await expect(page.locator("#world-list")).toContainText("No matching worlds");
  await page.locator("#world-search").fill("");
  const stale = await page.evaluate(async () => {
    const ui = dcsmcraft.ui,
      store = dcsmcraft.store,
      original = store.list.bind(store);
    const worlds = await original(),
      pending = [];
    store.list = () => new Promise((resolve) => pending.push(resolve));
    const old = ui.worlds(),
      fresh = ui.worlds();
    pending[1](worlds);
    await fresh;
    pending[0]([]);
    await old;
    const rows = document.querySelectorAll(".world-row").length;
    const leaving = ui.worlds();
    ui.settings();
    pending[2](worlds);
    await leaving;
    const screen = ui.screen;
    store.list = original;
    await ui.worlds();
    return { rows, screen };
  });
  expect(stale).toEqual({ rows: 3, screen: "settings" });
  await expect(page.locator(".world-row")).toHaveCount(3);
  expect(errors).toEqual([]);
  const out = process.env.DCSMCRAFT_TEST_ARTIFACTS || "test-results/verity";
  mkdirSync(out, { recursive: true });
  await page.screenshot({ path: out + "/player-qol.png" });
  writeFileSync(
    out + "/player-qol.json",
    JSON.stringify(
      {
        saved,
        loading,
        stale,
        searchNameAndSeed: true,
        naturalSort: true,
        errors,
      },
      null,
      2,
    ),
  );
});
