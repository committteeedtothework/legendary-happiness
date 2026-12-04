import { test, expect } from "@playwright/test";
import { B } from "../../src/data.js";
import { VERITY } from "../../src/verity-simulation.js";

async function startDance(page) {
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
  await page.locator("[name=difficulty]").selectOption("peaceful");
  await page.locator("[data-action=start-world]").click();
  await page.waitForFunction(() => dcsmcraft.active);
  await page.evaluate((B) => {
    const g = dcsmcraft;
    g.pause();
    g.rules.doMobSpawning = false;
    g.entities = [];
    for (let x = -12; x <= 12; x++)
      for (let z = -12; z <= 12; z++) {
        g.world.set(x, 199, z, B.stone);
        for (let y = 200; y < 207; y++) g.world.set(x, y, z, B.air);
      }
    Object.assign(g.player, {
      x: 0.5,
      y: 200,
      z: 3.5,
      yaw: 0,
      pitch: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      onGround: true,
      health: 20,
      fallStart: 200,
    });
    g.ui.encounters();
  }, B);
  await page.locator("[data-encounter=lord-verity]").click();
  await page.waitForFunction(
    () => dcsmcraft.player.verityDance?.phase === "dance",
  );
}
async function atBeat(page, beat) {
  await page.evaluate((time) => {
    const g = dcsmcraft,
      d = g.player.verityDance;
    d.time = time;
    g.world.settlements["lord-verity"].active.age = 2.4 + d.time;
    g.verity.visualTime = d.time;
    g.verity.lastTime = d.time;
    g.verity.renderDance = { ...d };
    g.verity.renderedAt = performance.now();
  }, beat * VERITY.beat + VERITY.beatOffset);
}
async function note(page) {
  return page.evaluate(() => dcsmcraft.player.verityDance.note || 0);
}

test("fresh presses drive dance prompts and held keys or sticks cannot advance them", async ({
  page,
}) => {
  test.setTimeout(180000);
  await startDance(page);
  const first = await page.locator(".verity-note.current").textContent();
  await page.waitForTimeout(1700);
  expect(await note(page)).toBe(0);
  expect(await page.locator(".verity-note.current").textContent()).toBe(first);
  expect(
    await page.locator("#verity-hud progress").evaluate((p) => p.value),
  ).toBe(0);
  await atBeat(page, 4);
  await page.keyboard.down("a");
  await expect.poll(() => note(page)).toBe(1);
  for (const [beat, key] of [
    [5, "d"],
    [6, "w"],
    [7, "s"],
  ]) {
    await atBeat(page, beat);
    await page.keyboard.press(key);
    await expect.poll(() => note(page)).toBe(beat - 3);
  }
  await atBeat(page, 8);
  await page.evaluate(() =>
    window.dispatchEvent(
      new KeyboardEvent("keydown", {
        code: "KeyA",
        repeat: false,
        bubbles: true,
      }),
    ),
  );
  expect(await note(page)).toBe(4);
  await page.keyboard.up("a");
  await atBeat(page, 9);
  await page.keyboard.press("a");
  await expect.poll(() => note(page)).toBe(5);
  await page.evaluate(() => {
    window.verityPad = {
      id: "Xbox 360 Controller (XInput STANDARD GAMEPAD)",
      index: 0,
      connected: true,
      mapping: "standard",
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({
        pressed: false,
        touched: false,
        value: 0,
      })),
    };
    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => [verityPad],
    });
  });
  await page.waitForTimeout(100);
  await atBeat(page, 10);
  await page.evaluate(() => (verityPad.axes[0] = 1));
  await expect.poll(() => note(page)).toBe(6);
  await atBeat(page, 11);
  await page.evaluate(() => verityPad.axes.splice(0, 2, 0, -1));
  await page.waitForTimeout(200);
  expect(await note(page)).toBe(6);
  await page.evaluate(() => verityPad.axes.splice(0, 2, 0, 0));
  await page.waitForTimeout(150);
  await atBeat(page, 12);
  await page.evaluate(() => (verityPad.axes[1] = -1));
  await expect.poll(() => note(page)).toBe(7);
  await page.evaluate(() => {
    verityPad.axes[1] = 1;
  });
  await page.waitForTimeout(150);
  expect(await note(page)).toBe(7);
  await page.evaluate(() => dcsmcraft.pause());
  await page.waitForTimeout(100);
  await page.locator("[data-action=resume]").click();
  await atBeat(page, 14);
  await page.waitForTimeout(150);
  expect(await note(page)).toBe(7);
  await page.evaluate(() => dcsmcraft.pause());
  await page.locator("[data-action=quit]").click();
  await page.waitForFunction(() => !dcsmcraft.active);
  await page.locator("[data-action=worlds]").click();
  await page.locator("[data-action=load]").first().click();
  await page.waitForFunction(
    () => dcsmcraft.player.verityDance?.phase === "dance",
  );
  await page.waitForTimeout(200);
  expect(await note(page)).toBe(7);
});

test.describe("touch dance presses", () => {
  test.use({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  test("fresh touch presses score once and an early press never activates later", async ({
    page,
  }) => {
    test.setTimeout(180000);
    await startDance(page);
    await page.touchscreen.tap(800, 300);
    await expect(page.locator("#verity-touch")).toBeVisible();
    await page.waitForFunction(() => !document.pointerLockElement);
    const early = await page.evaluate(() => {
      const g = dcsmcraft,
        d = g.player.verityDance;
      d.note = 1;
      d.used = [0];
      d.score = 2;
      d.time = 0.1;
      g.verity.renderDance = { ...d };
      g.verity.renderedAt = performance.now();
      const accepted = g.verity.input("right");
      d.time = 60 / 104;
      g.world.settlements["lord-verity"].active.age = 2.4 + d.time;
      g.verity.frame(1 / 60);
      const after = d.note;
      d.note = 0;
      d.used = [];
      d.score = 0;
      return { accepted, after };
    });
    expect(early).toEqual({ accepted: false, after: 1 });
    const bounds = await page
      .locator("#verity-touch [aria-label=left]")
      .boundingBox();
    const cdp = await page.context().newCDPSession(page);
    await atBeat(page, 4);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [
        {
          x: bounds.x + bounds.width / 2,
          y: bounds.y + bounds.height / 2,
          id: 1,
        },
      ],
    });
    await expect.poll(() => note(page)).toBe(1);
    // Stage the next left prompt while keeping the real touch contact held.
    await page.evaluate(() => {
      const d = dcsmcraft.player.verityDance;
      d.note = 4;
      d.used = [4, 5, 6, 7];
      d.score = 8;
    });
    await atBeat(page, 8);
    await page.waitForTimeout(700);
    expect(await note(page)).toBe(4);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await atBeat(page, 10);
    await page.locator("#verity-touch [aria-label=left]").tap();
    await expect.poll(() => note(page)).toBe(5);
  });
});
