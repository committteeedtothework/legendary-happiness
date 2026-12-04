import { test, expect } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { biolizardBotInput } from "../helpers/biolizard-bot.js";
const output = "artifacts/verification-2.28.0/browser";
async function create(page) {
  await page.addInitScript(() =>
    localStorage.setItem(
      "dcsmcraft-settings",
      JSON.stringify({
        renderDistance: 2,
        graphics: 1,
        distantTerrain: false,
        frameLimit: 30,
        volume: 0,
        musicEnabled: false,
        ambientSounds: false,
      }),
    ),
  );
  await page.goto("/");
  await page.waitForFunction(() => window.dcsmcraft?.initialized);
  await page.evaluate(() =>
    dcsmcraft.newWorld({
      name: "Shadow encounter",
      seed: "Wildflower",
      mode: "creative",
      difficulty: "peaceful",
    }),
  );
  await page.waitForFunction(() => dcsmcraft.running);
}
async function enter(page) {
  const rift = await page.evaluate(() => {
    const g = dcsmcraft;
    if (!g.biolizard.summonRift()) throw Error("No safe anomaly");
    return g.biolizard.record.rift;
  });
  await page.evaluate((p) => {
    const g = dcsmcraft;
    Object.assign(g.player, {
      x: p.x,
      y: p.y,
      z: p.z + 2.5,
      onGround: true,
      vx: 0,
      vy: 0,
      vz: 0,
    });
    g.biolizard.overworld(0.1);
  }, rift);
  await expect(page.locator("#biolizard-rift-prompt")).toBeVisible();
  await page.keyboard.press("KeyE");
  await page.waitForFunction(
    () =>
      dcsmcraft.biolizard.active &&
      dcsmcraft.biolizard.view &&
      !dcsmcraft.biolizard.pending,
  );
}
test("the supplied Shadow, anomaly, keyboard/pad/touch, checkpoints and safe return preserve the world", async ({
  page,
}) => {
  mkdirSync(output, { recursive: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await create(page);
  await page.evaluate(() => {
    dcsmcraft.player.xp = 92;
    dcsmcraft.inventory.slots[0] = { id: "diamond", count: 17 };
    dcsmcraft.biolizard.scan = 8.1;
    dcsmcraft.biolizard.overworld(0.1);
  });
  expect(await page.evaluate(() => !!dcsmcraft.biolizard.record.rift)).toBe(
    true,
  );
  await page.keyboard.press("Escape");
  await page.locator("[data-action=encounters]").click();
  await expect(page.locator('[data-encounter="biolizard"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await enter(page);
  const before = await page.evaluate(() => {
    const g = dcsmcraft;
    return {
      player: JSON.stringify(g.player),
      inventory: JSON.stringify(g.inventory.export()),
      tick: g.tickCount,
      time: g.time,
      xp: g.player.xp,
      shadowBones: Object.keys(g.biolizard.view.avatar.bones).length,
    };
  });
  expect(before.shadowBones).toBe(189);
  await page.waitForFunction(
    () => dcsmcraft.biolizard.session.stage === "chase",
  );
  await page.keyboard.down("KeyA");
  await page.waitForTimeout(250);
  await page.keyboard.up("KeyA");
  await page.keyboard.press("Space");
  await page.waitForFunction(() => dcsmcraft.biolizard.session.player.y > 0.2);
  await page.screenshot({ path: output + "/shadow-jump.png" });
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-bio=resume]")).toBeVisible();
  const time = await page.evaluate(() => dcsmcraft.biolizard.session.time);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => dcsmcraft.biolizard.session.time)).toBe(
    time,
  );
  await page.locator("[data-bio=resume]").click();
  // A standard PlayStation pad uses the shared mapping and device-aware glyphs.
  await page.evaluate(() => {
    window.bioButtons = Array(18).fill(0);
    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => [
        {
          id: "Sony DualSense 054c",
          connected: true,
          index: 0,
          mapping: "standard",
          axes: [-0.8, 0, 0, 0],
          buttons: window.bioButtons.map((v) => ({ value: v, pressed: !!v })),
        },
      ],
    });
  });
  const angle = await page.evaluate(
    () => dcsmcraft.biolizard.session.player.angle,
  );
  await page.waitForTimeout(200);
  expect(
    await page.evaluate(() => dcsmcraft.biolizard.session.player.angle),
  ).toBeLessThan(angle);
  await expect(page.locator(".bio-controls")).toContainText("×");
  await page.evaluate(() => {
    bioButtons[9] = 1;
  });
  await page.waitForFunction(() => dcsmcraft.ui.screen === "biolizard-pause");
  await page.evaluate(() => {
    bioButtons[9] = 0;
  });
  await page.waitForTimeout(80);
  await page.evaluate(() => {
    bioButtons[9] = 1;
  });
  await page.waitForFunction(() => dcsmcraft.ui.screen === "play");
  await page.evaluate(() => {
    bioButtons[9] = 0;
    Object.defineProperty(navigator, "getGamepads", {
      configurable: true,
      value: () => [],
    });
    dcsmcraft.settings.touch.mode = "on";
    dcsmcraft.touch.activate();
  });
  await expect(page.locator("#biolizard-touch")).toBeVisible();
  const touchAngle = await page.evaluate(
    () => dcsmcraft.biolizard.session.player.angle,
  );
  const contact = await page
      .locator("#biolizard-touch [data-key=KeyD]")
      .boundingBox(),
    cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [
      {
        x: contact.x + contact.width / 2,
        y: contact.y + contact.height / 2,
        id: 7,
      },
    ],
  });
  await page.waitForTimeout(120);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await cdp.detach();
  expect(
    await page.evaluate(() => dcsmcraft.biolizard.session.player.angle),
  ).toBeGreaterThan(touchAngle);
  expect(await page.evaluate(() => dcsmcraft.biolizard.touchKeys.size)).toBe(0);
  const saved = await page.evaluate(async () => {
    const g = dcsmcraft;
    g.pause();
    await g.save();
    return {
      id: g.id,
      hp: g.biolizard.session.hp,
      age: g.biolizard.session.time,
      player: JSON.stringify(g.player),
      inventory: JSON.stringify(g.inventory.export()),
      tick: g.tickCount,
      time: g.time,
    };
  });
  expect(saved.player).toBe(before.player);
  expect(saved.inventory).toBe(before.inventory);
  expect(saved.tick).toBe(before.tick);
  expect(saved.time).toBe(before.time);
  await page.reload();
  await page.locator("[data-action=load]").first().click();
  await page.waitForFunction(
    () =>
      dcsmcraft.biolizard.active &&
      dcsmcraft.biolizard.view &&
      !dcsmcraft.biolizard.pending,
  );
  await page.keyboard.press("Escape");
  const resumed = await page.evaluate(() => ({
    hp: dcsmcraft.biolizard.session.hp,
    age: dcsmcraft.biolizard.session.time,
    xp: dcsmcraft.player.xp,
    diamond: dcsmcraft.inventory.slots[0].count,
  }));
  expect(resumed.hp).toBe(saved.hp);
  expect(resumed.age).toBeGreaterThanOrEqual(saved.age);
  expect(resumed.age - saved.age).toBeLessThan(1);
  expect(resumed.xp).toBe(92);
  expect(resumed.diamond).toBe(17);
  await page.locator("[data-bio=return]").click();
  await page.waitForFunction(
    () => !dcsmcraft.biolizard.active && dcsmcraft.ui.screen === "play",
  );
  expect(
    await page.evaluate(() => JSON.stringify(dcsmcraft.inventory.export())),
  ).toBe(before.inventory);
  expect(
    await page.evaluate(() => dcsmcraft.biolizard.record.session),
  ).toBeNull();
  expect(errors).toEqual([]);
  writeFileSync(
    output + "/checkpoint-inputs.json",
    JSON.stringify({ before, saved, resumed, errors }, null, 2),
  );
});
test("a full real-time fight completes all six hits through fresh keyboard inputs and restores the Overworld", async ({
  page,
}) => {
  mkdirSync(output, { recursive: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await create(page);
  await enter(page);
  const baseline = await page.evaluate(() => ({
    player: JSON.stringify(dcsmcraft.player),
    inventory: JSON.stringify(dcsmcraft.inventory.export()),
    tick: dcsmcraft.tickCount,
    time: dcsmcraft.time,
  }));
  await page.evaluate((botSource) => {
    const bot = Function("return (" + botSource + ")")();
    let held = new Set(),
      lastAttack = false;
    window.bioSeen = [];
    window.bioBot = setInterval(() => {
      const b = dcsmcraft.biolizard,
        s = b.session;
      if (!b.active || !s) return;
      if (!bioSeen.includes(s.stage)) bioSeen.push(s.stage);
      const targets = b.view?.targetPoint
        ? [{ kind: b.view.targetPoint.kind }]
        : [];
      const i = bot(s, targets, lastAttack);
      lastAttack = !!i.attack;
      const next = new Set();
      if (i.x > 0) next.add("KeyD");
      if (i.x < 0) next.add("KeyA");
      if (i.y > 0) next.add("KeyW");
      if (i.y < 0) next.add("KeyS");
      if (i.boost) next.add("ShiftLeft");
      if (i.slide) next.add("ControlLeft");
      if (i.jump) next.add("Space");
      if (i.attack) next.add("KeyX");
      for (const k of held)
        if (!next.has(k))
          window.dispatchEvent(
            new KeyboardEvent("keyup", { code: k, bubbles: true }),
          );
      for (const k of next)
        if (!held.has(k))
          window.dispatchEvent(
            new KeyboardEvent("keydown", { code: k, bubbles: true }),
          );
      held = next;
    }, 50);
  }, biolizardBotInput.toString());
  await page.waitForFunction(
    () => ["victory", "defeat"].includes(dcsmcraft.biolizard.session.stage),
    null,
    { timeout: 190000 },
  );
  const result = await page.evaluate(() => {
    clearInterval(bioBot);
    dcsmcraft.biolizard.keys.clear();
    return {
      frozenPlayer: JSON.stringify(dcsmcraft.player),
      frozenInventory: JSON.stringify(dcsmcraft.inventory.export()),
      frozenTick: dcsmcraft.tickCount,
      frozenTime: dcsmcraft.time,
      stage: dcsmcraft.biolizard.session.stage,
      hits: dcsmcraft.biolizard.session.hits,
      time: dcsmcraft.biolizard.session.time,
      damage: dcsmcraft.biolizard.session.damage,
      seen: bioSeen,
    };
  });
  expect(result.frozenPlayer).toBe(baseline.player);
  expect(result.frozenInventory).toBe(baseline.inventory);
  expect(result.frozenTick).toBe(baseline.tick);
  expect(result.frozenTime).toBe(baseline.time);
  expect(result.stage).toBe("victory");
  expect(result.hits).toBe(6);
  expect(result.time).toBeGreaterThan(90);
  for (const s of ["chase", "barrage", "exposed", "eggs", "gravity"])
    expect(result.seen).toContain(s);
  await page.screenshot({ path: output + "/biolizard-victory.png" });
  await page.waitForFunction(() => dcsmcraft.ui.screen === "biolizard-result");
  await page.locator("[data-bio=return]").click();
  await page.waitForFunction(() => !dcsmcraft.biolizard.active);
  const restored = await page.evaluate(() => ({
    player: JSON.stringify(dcsmcraft.player),
    inventory: JSON.stringify(dcsmcraft.inventory.export()),
    tick: dcsmcraft.tickCount,
    time: dcsmcraft.time,
    completed: dcsmcraft.biolizard.record.completed,
    best: dcsmcraft.biolizard.record.best,
  }));
  expect(JSON.parse(restored.player).health).toBe(
    JSON.parse(baseline.player).health,
  );
  expect(JSON.parse(restored.player).xp).toBe(JSON.parse(baseline.player).xp);
  expect(restored.inventory).toBe(baseline.inventory);
  expect(restored.completed).toBe(1);
  expect(restored.best).toBeCloseTo(result.time);
  expect(errors).toEqual([]);
  writeFileSync(
    output + "/full-fight.json",
    JSON.stringify({ baseline, result, restored, errors }, null, 2),
  );
});
