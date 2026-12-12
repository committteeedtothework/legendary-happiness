import { test, expect } from "@playwright/test";
import { B } from "../../src/data.js";
import { createRelay } from "../../server/relay.mjs";

const gameURL = process.env.DCSMCRAFT_EXPANSION_TEST_URL || "/";
async function boot(page) {
  await page.addInitScript(() => {
    if (!localStorage.getItem("dcsmcraft-settings"))
      localStorage.setItem(
        "dcsmcraft-settings",
        JSON.stringify({
          graphics: 1,
          renderDistance: 2,
          distantTerrain: false,
          volume: 0,
          frameLimit: 30,
        }),
      );
  });
  await page.goto(gameURL);
  await page.waitForFunction(() => window.dcsmcraft?.initialized, undefined, {
    timeout: 40000,
  });
}
async function createWorld(page, mode = "survival") {
  await page.locator("[data-action=create]").click();
  await page.locator("[name=seed]").fill("Wildflower");
  await page.locator(`[name=mode][value=${mode}]`).check();
  await page.locator("[name=difficulty]").selectOption("normal");
  await page.locator("[data-action=start-world]").click();
  await page.waitForFunction(
    () =>
      dcsmcraft.active && dcsmcraft.running && dcsmcraft.ui.screen === "play",
  );
  await page.evaluate((stone) => {
    const g = dcsmcraft;
    g.rules.doMobSpawning = false;
    g.entities.length = 0;
    for (let x = -12; x <= 20; x++)
      for (let z = -16; z <= 16; z++) g.world.set(x, 199, z, stone);
    g.spawn = { x: 4.5, y: 200, z: 4.5 };
    Object.assign(g.player, {
      ...g.spawn,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: 0,
      fallStart: 200,
    });
  }, B.stone);
}

test("wardrobe import and the first office case work through game controls and survive reload", async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await boot(page);
  await page.locator("[data-action=skins]").click();
  await page.locator("#skin-category").selectOption("Mob Psycho 100");
  await expect(page.locator("[data-skin]")).toHaveCount(14);
  await page.locator("#skin-search").fill("Ritsu");
  await expect(page.locator("[data-skin]")).toHaveCount(1);
  await page.locator("[data-skin]").click();
  await page.getByRole("button", { name: "Favorite", exact: true }).click();
  await page.locator("#skin-category").selectOption("Favorites");
  await expect(page.locator("[data-skin]")).toHaveCount(1);
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 64;
    const context = canvas.getContext("2d");
    context.fillStyle = "#5789cb";
    context.fillRect(0, 0, 64, 64);
    return canvas.toDataURL().split(",")[1];
  });
  await page.locator("#imported-slim").check();
  await page.locator("#skin-import").setInputFiles({
    name: "Azure.png",
    mimeType: "image/png",
    buffer: Buffer.from(data, "base64"),
  });
  await expect(page.locator("#skin-name")).toHaveText("Azure");
  const imported = await page.evaluate(
    () => dcsmcraft.ui.skinPreview.model.userData.skin,
  );
  expect(imported).toMatch(/^custom-/);
  await page.getByRole("button", { name: "Done", exact: true }).click();

  await createWorld(page);
  await expect(page.locator("#psychic-hud")).toBeHidden();
  await page.keyboard.press("Backslash");
  await page
    .getByRole("button", { name: "Begin consultation", exact: true })
    .click();
  await page.getByRole("button", { name: "Begin case", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Locate current case", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  if (!(await page.evaluate(() => dcsmcraft.running)))
    await page.keyboard.press("Escape");
  await page.waitForFunction(() => dcsmcraft.running);
  const bar = page.locator("#psychic-abilities");
  await expect(bar.locator(".psi-slot")).toHaveCount(10);
  await expect(bar.locator('[data-psychic-slot="exorcise"] kbd')).toHaveText(
    "0",
  );
  await page.keyboard.press("Digit5");
  expect(await page.evaluate(() => dcsmcraft.inventory.selected)).toBe(4);
  const aim = () =>
    page.evaluate(() => {
      const { player: p, entities } = dcsmcraft;
      const actor = entities.find((e) => e.id === p.psychic.mission);
      if (!actor) return;
      p.yaw = Math.atan2(p.x - actor.x, p.z - actor.z);
      p.pitch = Math.atan2(
        actor.y + 0.67 - (p.y + (p.crouching ? 1.35 : 1.62)),
        Math.hypot(actor.x - p.x, actor.z - p.z),
      );
    });
  await aim();
  await page.keyboard.down("Shift");
  await page.keyboard.down("Digit0");
  try {
    await page.waitForFunction(() => dcsmcraft.player.psychic.charge >= 27);
    await aim();
  } finally {
    await page.keyboard.up("Digit0");
    await page.keyboard.up("Shift");
  }
  await page.waitForFunction(() => dcsmcraft.player.psychic.stage === 1);
  expect(await page.evaluate(() => dcsmcraft.inventory.selected)).toBe(4);
  const id = await page.evaluate(async () => {
    await dcsmcraft.save();
    return dcsmcraft.id;
  });
  await page.reload();
  await page.waitForFunction(() => window.dcsmcraft?.initialized);
  await page.evaluate((id) => dcsmcraft.loadWorld(id), id);
  await page.waitForFunction(
    () => dcsmcraft.active && dcsmcraft.ui.screen === "play",
  );
  const loaded = await page.evaluate(() => ({
    skin: dcsmcraft.settings.skin,
    stage: dcsmcraft.player.psychic.stage,
    unlocked: dcsmcraft.player.psychic.unlocked,
    selected: dcsmcraft.player.psychic.selected,
  }));
  expect(loaded).toEqual({
    skin: imported,
    stage: 1,
    unlocked: ["mob", "reigen", "ritsu"],
    selected: "blast",
  });
  expect(errors).toEqual([]);
});

test("the host resolves a connected guest’s cast and receives their outfit", async ({
  browser,
}) => {
  test.setTimeout(180000);
  const relay = createRelay();
  const { port } = await relay.listen(0, "127.0.0.1");
  const host = await browser.newPage(),
    guest = await browser.newPage();
  const errors = [];
  for (const page of [host, guest])
    page.on("pageerror", (error) => errors.push(error.message));
  try {
    await Promise.all([boot(host), boot(guest)]);
    await createWorld(host);
    const invite = await host.evaluate(async (server) => {
      await dcsmcraft.multiplayer.connect({ server, name: "Guide" });
      return dcsmcraft.multiplayer.invite;
    }, `http://127.0.0.1:${port}`);
    await guest.evaluate(async (invite) => {
      dcsmcraft.settings.skin = "mob_casual";
      await dcsmcraft.multiplayer.connect({ invite, name: "Esper" });
    }, invite);
    await guest.waitForFunction(() => dcsmcraft.multiplayer.sessionReady);
    await host.waitForFunction(() =>
      [...dcsmcraft.multiplayer.peers.values()].some(
        (p) => p.skin === "mob_casual",
      ),
    );
    await guest.evaluate(() => dcsmcraft.pause());
    await guest.locator('[data-action="psychic-menu"]').click();
    await guest
      .getByRole("button", { name: "Begin consultation", exact: true })
      .click();
    await guest.getByRole("button", { name: "Abilities", exact: true }).click();
    await guest
      .getByRole("button", { name: "Cast Barrier", exact: true })
      .click();
    await host.waitForFunction(
      () =>
        [...dcsmcraft.multiplayer.peers.values()][0]?.player.psychic?.guard > 0,
    );
    await guest.waitForFunction(
      () =>
        dcsmcraft.player.psychic?.guard > 0 &&
        dcsmcraft.player.psychic.energy < 60,
    );
    expect(await host.evaluate(() => dcsmcraft.player.psychic)).toBeUndefined();
    expect(errors).toEqual([]);
  } finally {
    await guest.close();
    await host.close();
    await relay.close();
  }
});

test("the generated office opens through Reigen and sends the first case outside", async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await boot(page);
  await page.locator("[data-action=create]").click();
  await page.locator("[name=seed]").fill("DCSMCRAFT");
  await page.locator("[name=difficulty]").selectOption("normal");
  await page.locator("[data-action=start-world]").click();
  await page.waitForFunction(
    () => dcsmcraft.running && !!dcsmcraft.world.settlements["psychic:office"],
  );
  await page.mouse.click(640, 400);
  await page.waitForFunction(
    () => document.pointerLockElement || dcsmcraft.pointerLockFallback,
  );
  const office = await page.evaluate(() => {
    const g = dcsmcraft,
      office = g.world.settlements["psychic:office"];
    Object.assign(g.player, {
      x: office.x + 0.5,
      y: office.y,
      z: office.z - 1.75,
      yaw: Math.PI,
      pitch: -0.08,
      vx: 0,
      vy: 0,
      vz: 0,
      fallStart: office.y,
    });
    return office;
  });
  await page.waitForFunction(
    () => dcsmcraft.renderer.mobMeshes.get("psychic:reigen")?.visible,
  );
  await expect(page.locator("#target-label")).toContainText("Reigen · Consult");
  await page.mouse.click(640, 400, { button: "right" });
  await expect(
    page.getByRole("heading", { name: "Spirits and Such" }),
  ).toBeVisible();
  await expect(
    page.getByText(`Office entrance · X ${office.x}, Z ${office.z - 4}`),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Begin consultation", exact: true })
    .click();
  await page.getByRole("button", { name: "Begin case", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Locate current case", exact: true }),
  ).toBeVisible();
  const encounter = await page.evaluate(() => {
    const g = dcsmcraft;
    const enemy = g.entities.find((e) => e.id === g.player.psychic.mission);
    return { type: enemy.type, z: enemy.z };
  });
  expect(encounter.type).toBe("wandering_spirit");
  expect(encounter.z).toBeLessThan(office.z - 5);
  const saved = await page.evaluate(async () => {
    const g = dcsmcraft;
    await g.save();
    const { data } = await g.store.load(g.id);
    return {
      office: data.settlements["psychic:office"],
      mission: data.player.psychic.mission,
    };
  });
  expect(saved.office).toEqual(office);
  expect(saved.mission).toBeTruthy();
  expect(errors).toEqual([]);
});

test("the moveset dossier previews locked characters and maps every equipped move to controller and touch controls", async ({
  page,
}) => {
  test.setTimeout(180000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => {
    window.psychicPad = null;
    Object.defineProperty(navigator, "getGamepads", {
      value: () => [window.psychicPad],
    });
  });
  await boot(page);
  await createWorld(page);
  await page.keyboard.press("Backslash");
  await page
    .getByRole("button", { name: "Begin consultation", exact: true })
    .click();
  await page.getByRole("button", { name: "Abilities", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Abilities" })).toBeVisible();
  await page
    .locator('[data-action="psychic-preview"][data-psychic-id="serizawa"]')
    .click();
  await expect(page.getByText("Umbrella Field", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Charged Business Card", { exact: true }).first(),
  ).toBeVisible();
  const dock = page.getByLabel("Ability bar side");
  await expect(dock).toHaveValue("right");
  await dock.selectOption("left");
  await expect(
    page.getByText("Unlocked by completing", { exact: false }),
  ).toBeVisible();
  await expect(page.locator(".psi-cast")).toHaveCount(0);
  await page
    .locator('[data-action="psychic-preview"][data-psychic-id="reigen"]')
    .click();
  await page.getByRole("button", { name: "Use Reigen’s moveset" }).click();
  await expect(page.locator(".psi-moves li")).toHaveCount(6);
  await expect(
    page.locator(".psi-moves").getByText("Salt Splash", { exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page
      .locator(".psi-office")
      .evaluate((menu) => menu.scrollWidth <= menu.clientWidth + 1),
  ).toBe(true);
  await page
    .locator('[data-action="psychic-preview"][data-psychic-id="mob"]')
    .click();
  await page.getByRole("button", { name: "Use Mob’s moveset" }).click();
  await page.keyboard.press("Escape");
  if (!(await page.evaluate(() => dcsmcraft.running)))
    await page.keyboard.press("Escape");
  await page.waitForFunction(() => dcsmcraft.running);
  await page.evaluate(() => {
    const make = (pressed) =>
      Array.from({ length: 18 }, (_, i) => ({
        pressed: pressed.includes(i),
        value: pressed.includes(i) ? 1 : 0,
      }));
    window.psychicPad = {
      id: "Xbox Wireless",
      connected: true,
      index: 0,
      mapping: "standard",
      axes: [0, 0, 0, 0],
      buttons: make([4]),
    };
    window.setPsychicPad = (pressed) => {
      window.psychicPad.buttons = make(pressed);
    };
  });
  const bar = page.locator("#psychic-abilities");
  const hud = page.locator("#psychic-overlay");
  await expect(hud).toHaveAttribute("data-dock", "left");
  expect((await hud.boundingBox()).x).toBeLessThan(20);
  await expect(bar).toHaveAttribute("data-device", "controller");
  await expect(bar.locator('[data-psychic-slot="barrier"] kbd')).toHaveText(
    "X",
  );
  await page.evaluate(() => window.setPsychicPad([4, 2]));
  await page.waitForFunction(
    () => dcsmcraft.player.psychic.chargingAbility === "barrier",
  );
  await page.evaluate(() => window.setPsychicPad([4]));
  await page.waitForFunction(() => dcsmcraft.player.psychic.guard > 0);
  await page.waitForFunction(
    () => dcsmcraft.renderer.psychicVisuals.ribbons.count > 0,
  );
  await page.evaluate(() => {
    window.psychicPad = null;
    dcsmcraft.settings.touch.mode = "on";
    dcsmcraft.touch.activate();
  });
  await expect(bar).toHaveAttribute("data-device", "touch");
  const clock = page.locator(".world-clock");
  const clockBox = await clock.boundingBox();
  const dockBox = await hud.boundingBox();
  expect(dockBox.y).toBeGreaterThanOrEqual(clockBox.y + clockBox.height);
  const detection = bar.locator('[data-psychic-slot="detect"]');
  const box = await detection.boundingBox();
  const session = await page.context().newCDPSession(page);
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
  });
  await page.waitForFunction(
    () => dcsmcraft.player.psychic.chargingAbility === "detect",
  );
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await page.waitForFunction(() => dcsmcraft.player.psychic.detect > 0);
  expect(errors).toEqual([]);
});

test("the three psychic bosses commit their own attacks, show warnings, and can be defeated or dismissed", async ({
  page,
}) => {
  test.setTimeout(360000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (/WebGLProgram|Shader Error|GL_INVALID/.test(msg.text()))
      errors.push(msg.text());
  });
  await boot(page);
  await createWorld(page, "creative");
  await page.keyboard.press("Backslash");
  await page
    .getByRole("button", { name: "Begin consultation", exact: true })
    .click();
  for (const [type, attack, phase, transition] of [
    ["mogami_spirit", "Haunting Echo", "Fractured Reality", "Mirage Cross"],
    ["toichiro_overload", "Redline Charge", "Maximum Output", "Maximum Output"],
    ["divine_dimple", "Divine Roots", "Golden Bloom", "Golden Harvest"],
  ]) {
    await page.evaluate(() => {
      Object.assign(dcsmcraft.player, {
        x: 4.5,
        y: 200,
        z: 4.5,
        yaw: 0,
        pitch: 0,
        vy: 0,
      });
      dcsmcraft.pause();
    });
    await page.locator('[data-action="encounters"]').click();
    await page
      .locator(`[data-encounter="${type}"][data-action="summon-encounter"]`)
      .click();
    const hud = page.locator("#psychic-boss-hud");
    await expect(hud).toBeVisible();
    await expect(hud.locator(".psi-warning strong")).toHaveText(attack, {
      timeout: 30000,
    });
    await page.waitForFunction(
      () => dcsmcraft.renderer.psychicVisuals.warnings.count > 0,
    );
    await page.waitForFunction(() => {
      const title = document.querySelector("#psychic-boss-hud header strong");
      return (
        title &&
        getComputedStyle(title).fontFamily.includes("DCSFrontiers") &&
        document.fonts.check("800 24px DCSFrontiers")
      );
    });
    await page.waitForFunction(
      (id) => dcsmcraft.entities.some((e) => e.type === id && e.psiStrike > 0),
      type,
    );
    await page.evaluate((id) => {
      const boss = dcsmcraft.entities.find((e) => e.type === id);
      boss.hp = boss.maxHp * 0.55;
    }, type);
    await expect(hud.locator("header > span")).toHaveText(phase);
    await expect(hud.locator(".psi-warning strong")).toHaveText(transition);
    await page.waitForFunction(() => !dcsmcraft.ui.summoningEncounter);
    if (type === "divine_dimple") {
      await page.evaluate((id) => {
        const boss = dcsmcraft.entities.find((e) => e.type === id);
        const p = dcsmcraft.player;
        const dx = boss.x - p.x,
          dz = boss.z - p.z;
        p.yaw = Math.atan2(-dx, -dz);
        p.pitch = Math.atan2(boss.y + 1.425 - (p.y + 1.62), Math.hypot(dx, dz));
        boss.hp = 5;
      }, type);
      await page.keyboard.press("Shift+Digit0");
      await page.waitForFunction(
        (id) => dcsmcraft.entities.some((e) => e.type === id && e.psiFade > 0),
        type,
      );
      await expect(hud).toBeHidden();
      await page.waitForFunction(
        (id) => dcsmcraft.entities.every((e) => e.type !== id),
        type,
      );
    } else {
      await page.evaluate(() => dcsmcraft.pause());
      await page.locator('[data-action="encounters"]').click();
      await page.locator(`[data-end-encounter="${type}"]`).click();
      await page.waitForFunction(
        (id) => dcsmcraft.entities.every((e) => e.type !== id),
        type,
      );
      await page.waitForFunction(() => !dcsmcraft.ui.endingEncounter);
    }
  }
  expect(errors).toEqual([]);
});
