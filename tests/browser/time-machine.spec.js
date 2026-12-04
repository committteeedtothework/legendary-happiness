import { test, expect } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const out = "artifacts/verification-2.33.0/time-machine";
async function boot(page, mode = "survival") {
  mkdirSync(out, { recursive: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (/Shader Error|GL_INVALID|WebGLProgram/.test(m.text()))
      errors.push(m.text());
  });
  await page.addInitScript(() =>
    localStorage.setItem(
      "dcsmcraft-settings",
      JSON.stringify({
        graphics: 1,
        renderDistance: 2,
        distantTerrain: false,
        volume: 0.2,
        effectsVolume: 0.8,
        musicEnabled: false,
        ambientSounds: false,
        frameLimit: 30,
      }),
    ),
  );
  await page.goto("/");
  await page.waitForFunction(() => window.dcsmcraft?.initialized);
  await page.evaluate(
    (mode) =>
      dcsmcraft.newWorld({
        name: "Time machine",
        seed: "Timeline browser",
        mode,
        difficulty: "peaceful",
      }),
    mode,
  );
  await page.waitForFunction(() => dcsmcraft.running);
  await page.evaluate(async () => {
    const g = dcsmcraft,
      { B } = await import("/src/data.js");
    for (let x = 0; x < 12; x++)
      for (let z = 0; z < 12; z++) {
        g.world.set(x, 199, z, B.stone);
        for (let y = 200; y < 204; y++) g.world.set(x, y, z, B.air);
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
    g.inventory.slots.fill(null);
    g.world.set(6, 200, 6, B.gold_block);
  });
  return errors;
}
async function openMachine(page) {
  await page.evaluate(async () => {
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
  await expect(
    page.getByRole("heading", { name: "Time Machine", exact: true }),
  ).toBeVisible();
}
async function placeHeld(page) {
  return page.evaluate(async () => {
    const g = dcsmcraft,
      { B } = await import("/src/data.js");
    g.lastPlace = -100;
    g.target = {
      x: 3,
      y: 199,
      z: 3,
      id: B.stone,
      normal: { x: 0, y: 1, z: 0 },
      distance: 3,
    };
    g.use();
    return g.world.get(3, 200, 3);
  });
}
async function travel(page, era) {
  await openMachine(page);
  await page.locator(`[data-time-era=${era}]`).click();
  await page.waitForFunction(
    (e) =>
      dcsmcraft.timeMachine.record.era === e &&
      !dcsmcraft.timeMachine.busy &&
      dcsmcraft.running,
    era,
    { timeout: 60000 },
  );
}
test("craft, place, power and travel with persistent independent timelines and original inventory", async ({
  page,
}) => {
  const errors = await boot(page);
  await page.evaluate(async () => {
    const g = dcsmcraft,
      { makeStack } = await import("/src/data.js");
    for (const [id, count] of [
      ["iron_ingot", 4],
      ["glass", 1],
      ["copper_ingot", 2],
      ["diamond", 1],
      ["redstone", 1],
    ])
      g.inventory.add(makeStack(id, count));
    g.openInventory("table");
  });
  if (await page.locator("#recipe-search").isHidden())
    await page.locator(".recipe-book-toggle").click();
  await page.locator("#recipe-search").fill("Time Machine");
  const card = page.locator(
    '[data-action=recipe][aria-label^="Time Machine,"]',
  );
  await expect(card).toHaveAttribute("data-ready", "true");
  await card.click();
  await page.locator("[data-action=craft]").click();
  expect(await page.evaluate(() => dcsmcraft.inventory.cursor.id)).toBe(
    "time_machine",
  );
  await page.locator('[data-ref=inventory][data-index="0"]').click();
  await page.keyboard.press("Escape");
  const placed = await placeHeld(page);
  expect(
    await page.evaluate(
      async (id) => id === (await import("/src/data.js")).B.time_machine,
      placed,
    ),
  ).toBe(true);
  await page.evaluate(() => {
    dcsmcraft.inventory.add({ id: "time_stone", count: 2 });
  });
  await openMachine(page);
  await expect(page.locator("[data-time-activate]")).toBeDisabled();
  await page.locator("[data-action=resume]").click();
  await page.evaluate(() => {
    dcsmcraft.inventory.add({ id: "time_stone", count: 1 });
    dcsmcraft.inventory.add({ id: "diamond", count: 7 });
    dcsmcraft.player.xp = 65;
  });
  await openMachine(page);
  await page.locator("[data-time-activate]").click();
  await expect(page.locator(".time-machine-heading p")).toHaveText(
    "Powered · Ready to travel",
  );
  expect(
    await page.evaluate(() =>
      dcsmcraft.inventory.slots
        .filter((s) => s?.id === "time_stone")
        .reduce((n, s) => n + s.count, 0),
    ),
  ).toBe(0);
  await page.screenshot({ path: out + "/powered-menu.png" });
  await page.locator("[data-time-era=past]").click();
  await page.waitForFunction(
    () => dcsmcraft.running && dcsmcraft.timeMachine.record.era === "past",
  );
  await expect(page.locator("#time-era-badge")).toContainText("Past");
  await page.evaluate(async () => {
    const { B } = await import("/src/data.js");
    dcsmcraft.world.set(6, 200, 6, B.copper_block);
  });
  await travel(page, "future");
  expect(
    await page.evaluate(
      async () =>
        dcsmcraft.world.get(6, 200, 6) ===
        (await import("/src/data.js")).B.gold_block,
    ),
  ).toBe(true);
  await page.evaluate(async () => {
    const { B } = await import("/src/data.js");
    dcsmcraft.world.set(6, 200, 6, B.iron_block);
  });
  await travel(page, "present");
  expect(
    await page.evaluate(
      async () =>
        dcsmcraft.world.get(6, 200, 6) ===
        (await import("/src/data.js")).B.gold_block,
    ),
  ).toBe(true);
  const id = await page.evaluate(async () => {
    await dcsmcraft.save();
    return dcsmcraft.id;
  });
  await page.evaluate((id) => dcsmcraft.loadWorld(id), id);
  await page.waitForFunction(() => dcsmcraft.running);
  await travel(page, "past");
  expect(
    await page.evaluate(
      async () =>
        dcsmcraft.world.get(6, 200, 6) ===
        (await import("/src/data.js")).B.copper_block,
    ),
  ).toBe(true);
  const result = await page.evaluate(() => ({
    era: dcsmcraft.timeMachine.record.era,
    archives: Object.keys(dcsmcraft.timeMachine.record.archives),
    diamonds: dcsmcraft.inventory.slots
      .filter((s) => s?.id === "diamond")
      .reduce((n, s) => n + s.count, 0),
    xp: dcsmcraft.player.xp,
    record: dcsmcraft.timeMachine.export(),
  }));
  expect(result.diamonds).toBe(7);
  expect(result.xp).toBe(65);
  expect(errors).toEqual([]);
  await page.screenshot({ path: out + "/past-machine.png" });
  writeFileSync(
    out + "/craft-travel.json",
    JSON.stringify({ result, errors }, null, 2),
  );
});
test("Creative exposes a fully powered machine and its menu fits touch screens", async ({
  page,
}) => {
  const errors = await boot(page, "creative");
  await page.evaluate(() => dcsmcraft.openInventory("personal"));
  await page.getByRole("tab", { name: "Tools & Travel", exact: true }).click();
  await page.locator("#creative-search").fill("Powered Time Machine");
  await expect(page.locator(".creative-slot")).toHaveCount(1);
  await page.locator(".creative-slot").click();
  await page.locator('[data-ref=inventory][data-index="0"]').click();
  await page.keyboard.press("Escape");
  await placeHeld(page);
  await openMachine(page);
  await expect(page.locator("[data-time-activate]")).toHaveCount(0);
  await expect(page.locator("[data-time-era=future]")).toBeEnabled();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: out + "/touch-menu.png" });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.locator("[data-time-era=future]").tap();
  await page.waitForFunction(
    () => dcsmcraft.running && dcsmcraft.timeMachine.record.era === "future",
  );
  expect(
    await page.evaluate(
      () =>
        dcsmcraft.inventory.slots.filter((s) => s?.id === "time_stone").length,
    ),
  ).toBe(0);
  expect(errors).toEqual([]);
  writeFileSync(
    out + "/creative-touch.json",
    JSON.stringify(
      { poweredWithoutStones: true, touchTravel: true, errors },
      null,
      2,
    ),
  );
});
test("real placement AudioBuffers use distinct materials, reuse texture variants and clean up voices", async ({
  page,
}) => {
  const errors = await boot(page, "creative");
  await page.mouse.click(20, 20);
  const result = await page.evaluate(async () => {
    const a = dcsmcraft.audio;
    a.unlock();
    await a.context.resume();
    const records = [],
      original = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer)
        records.push({ buffer: this.buffer, rate: this.playbackRate.value });
      return original.apply(this, args);
    };
    try {
      for (const k of [
        "stone",
        "planks",
        "glass",
        "red_wool",
        "blue_wool",
        "amethyst_block",
        "iron_block",
        "copper_block",
      ])
        a.tone("place", k);
    } finally {
      AudioBufferSourceNode.prototype.start = original;
    }
    const keys = [...a.lastVariant.keys()].filter((k) =>
      k.startsWith("block-place:"),
    );
    const same = a.bank["block-place:wool"].length === 4,
      legacy = a.bank["place:stone"];
    return {
      keys,
      same,
      legacySeparated: records[0].buffer !== legacy[0],
      durations: records.map((r) => r.buffer.duration),
      rate: a.context.sampleRate,
      voices: a.active,
    };
  });
  expect(result.keys).toHaveLength(7);
  expect(result.same).toBe(true);
  expect(result.legacySeparated).toBe(true);
  expect(result.rate).toBeGreaterThanOrEqual(44100);
  expect(result.durations.every((n) => n >= 0.25)).toBe(true);
  await page.waitForFunction(() => dcsmcraft.audio.active === 0);
  expect(errors).toEqual([]);
  writeFileSync(
    out + "/audio.json",
    JSON.stringify({ result, errors }, null, 2),
  );
});

test("each boss victory grants a Time Stone once and failed Biolizard saves return the reward", async ({
  page,
}) => {
  const errors = await boot(page, "creative"),
    rewards = [];
  await page.evaluate(()=>dcsmcraft.world.set(6,200,6,0));
  for (const titan of ["giganto", "wyvern"]) {
    await page.evaluate((titan) => {
      const g = dcsmcraft,
        e = g.giganto,
        r = titan === "wyvern" ? e.wyvern.record : e.record;
      g.running = false;
      Object.assign(g.player, {
        x: 4.5,
        y: 200,
        z: 7,
        onGround: true,
        health: 20,
        vx: 0,
        vy: 0,
        vz: 0,
      });
      r.portal = {
        id: titan + ":summoned:stone-test",
        cell: "stone-test",
        x: 4,
        y: 200,
        z: 4,
      };
      r.cooldownUntil = 0;
      r.config.enabled = true;
      e.overworld(0.01);
      g.running = true;
    }, titan);
    expect(await page.evaluate(() => dcsmcraft.giganto.enter())).toBe(true);
    await page.waitForFunction(
      () => dcsmcraft.giganto.view?.assetsReady,
      null,
      { timeout: 120000 },
    );
    const reward = await page.evaluate(async (titan) => {
      const g = dcsmcraft,
        e = g.giganto;
      g.running = false;
      e.view.draw = () => {};
      Object.assign(e.session, {
        stage: "victory",
        won: true,
        returnPortal: { crossed: true, fade: 0.45 },
      });
      const before = g.inventory.slots
        .filter((s) => s?.id === "time_stone")
        .reduce((n, s) => n + s.count, 0);
      const first = await e.exit(),
        second = await e.exit();
      const count = g.inventory.slots
        .filter((s) => s?.id === "time_stone")
        .reduce((n, s) => n + s.count, 0);
      return { titan, before, count, first, second };
    }, titan);
    expect(reward.count).toBe(reward.before + 1);
    expect(reward.first).not.toBe(false);
    expect(reward.second).toBe(false);
    rewards.push(reward);
  }
  const site = await page.evaluate(() => {
    if (!dcsmcraft.biolizard.summonRift()) throw Error("No safe rift");
    return dcsmcraft.biolizard.record.rift;
  });
  await page.evaluate((p) => {
    Object.assign(dcsmcraft.player, {
      x: p.x,
      y: p.y,
      z: p.z + 2.5,
      onGround: true,
      vx: 0,
      vy: 0,
      vz: 0,
    });
    dcsmcraft.biolizard.overworld(0.1);
  }, site);
  expect(await page.evaluate(() => dcsmcraft.biolizard.enter())).not.toBe(
    false,
  );
  await page.waitForFunction(
    () => dcsmcraft.biolizard.view && !dcsmcraft.biolizard.pending,
  );
  const bio = await page.evaluate(async () => {
    const g = dcsmcraft,
      b = g.biolizard;
    g.running = false;
    b.view.frame = () => {};
    Object.assign(b.session, {
      stage: "victory",
      hp: 0,
      hits: 6,
      age: 7.5,
      time: 118,
    });
    const count = () =>
        g.inventory.slots
          .filter((s) => s?.id === "time_stone")
          .reduce((n, s) => n + s.count, 0),
      before = count();
    const save = g.save.bind(g);
    g.save = async () => {
      throw Error("simulated storage failure");
    };
    const failed = await b.finish(),
      afterFailure = count();
    g.save = save;
    const first = await b.finish(),
      second = await b.finish();
    return { before, failed, afterFailure, first, second, count: count() };
  });
  expect(bio.failed).toBe(false);
  expect(bio.afterFailure).toBe(bio.before);
  expect(bio.first).toBe(true);
  expect(bio.second).toBe(false);
  expect(bio.count).toBe(3);
  expect(errors).toEqual([]);
  writeFileSync(
    out + "/boss-rewards.json",
    JSON.stringify(
      { stagedVictoryReceipts: true, rewards, bio, errors },
      null,
      2,
    ),
  );
});
