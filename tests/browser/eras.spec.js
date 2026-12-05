import { test, expect } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
const out = "artifacts/verification-2.34.0/eras";
async function boot(page) {
  mkdirSync(out, { recursive: true });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log("Page error:", e.message);
  });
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
        volume: 0,
        musicEnabled: false,
        ambientSounds: false,
        frameLimit: 30,
      }),
    ),
  );
  await page.goto("/");
  await page.waitForFunction(() => window.dcsmcraft?.initialized);
  await page.evaluate(() =>
    dcsmcraft.newWorld({
      name: "Era expedition",
      seed: "Era expedition",
      mode: "creative",
      difficulty: "peaceful",
    }),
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
    g.world.set(3, 200, 3, B.powered_time_machine);
    g.world.set(6, 200, 6, B.gold_block);
    g.inventory.slots[0] = { id: "diamond", count: 7 };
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
  });
  return errors;
}
async function travel(page, era) {
  const state = await page.evaluate(() => {
    const g = dcsmcraft;
    Object.assign(g.player, {
      x: 3.5,
      y: 200,
      z: 5.5,
      flying: true,
      vx: 0,
      vy: 0,
      vz: 0,
    });
    g.lastPlace = -100;
    g.target = {
      x: 3,
      y: 200,
      z: 3,
      id: g.world.get(3, 200, 3),
      normal: { x: 0, y: 0, z: 1 },
      distance: 3,
    };
    g.player.crouching = false;
    g.use();
    return {
      era: g.world.era,
      target: g.target?.id,
      site: g.timeMachine.site,
      available: g.timeMachine.available(),
      screen: g.ui.screen,
      position: { x: g.player.x, y: g.player.y, z: g.player.z },
    };
  });
  console.log("Machine", era, JSON.stringify(state));
  await expect(
    page.getByRole("heading", { name: "Time Machine", exact: true }),
  ).toBeVisible();
  await page.locator(`[data-time-era=${era}]`).click();
  await page.waitForFunction(
    (era) =>
      dcsmcraft.running &&
      !dcsmcraft.timeMachine.busy &&
      dcsmcraft.timeMachine.record.era === era,
    era,
    { timeout: 60000 },
  );
  expect(await page.evaluate(() => dcsmcraft.world.era)).toBe(era);
}
async function observe(page, era) {
  return await page.evaluate(async (era) => {
    const g = dcsmcraft,
      { citySites, cityBuildings } = await import("/src/era-world.js"),
      { createEntity } = await import("/src/simulation.js"),
      { B } = await import("/src/data.js");
    let site;
    if (era === "future") {
      outer: for (let z = -4; z <= 4; z++)
        for (let x = -4; x <= 4; x++) {
          const s = citySites(g.world, x * 192 + 96, z * 192 + 96)[0];
          if (s && cityBuildings(g.world, s).length) {
            site = s;
            break outer;
          }
        }
    } else {
      outer: for (let z = -256; z <= 256; z += 16)
        for (let x = -256; x <= 256; x += 16) {
          const t = g.world.terrain(x, z);
          if (t.biome === "fern_jungle" && t.h > 66) {
            site = { x, z, y: t.h };
            break outer;
          }
        }
    }
    if (!site) throw Error("No era landmark");
    g.time = era === "future" ? 15000 : 6000;
    g.entities = [];
    const types =
      era === "past"
        ? ["triceratops", "stegosaurus", "brachiosaurus", "pteranodon"]
        : [
            "courier_bot",
            "maintenance_drone",
            "chrome_sentinel",
            "scrap_hound",
          ];
    for (let i = 0; i < types.length; i++) {
      const x = site.x + (i - 1.5) * 4,
        z = site.z + 4,
        e = createEntity(g, types[i], x, z);
      e.y = g.world.terrain(x, z).h + 1.1;
      g.entities.push(e);
    }
    Object.assign(g.player, {
      x: site.x,
      y: Math.max(
        site.y + (era === "future" ? 18 : 12),
        g.world.terrain(site.x, site.z + 25).h + 12,
      ),
      z: site.z + 25,
      yaw: 0,
      pitch: Math.atan2(
        site.y +
          (era === "future" ? 9 : 2) -
          (Math.max(
            site.y + (era === "future" ? 18 : 12),
            g.world.terrain(site.x, site.z + 25).h + 12,
          ) +
            1.6),
        25,
      ),
      flying: true,
      vx: 0,
      vy: 0,
      vz: 0,
    });
    g.renderer.loadAround(g.player.x, g.player.z, 2, 9);
    return {
      site,
      biome: g.world.terrain(site.x, site.z).biome,
      era: g.world.era,
      types,
    };
  }, era);
}
test("actual machine UI loads visibly distinct eras and preserves builds through save/reload and returns", async ({
  page,
}) => {
  const errors = await boot(page);
  await travel(page, "past");
  const past = await observe(page, "past");
  await page.waitForFunction(() => dcsmcraft.renderer.meshes.size > 8);
  await page.waitForFunction(() => dcsmcraft.renderer.streamSettled, null, {
    timeout: 90000,
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: out + "/prehistoric-world.png" });
  const pastMeshes = await page.evaluate(() =>
    [...dcsmcraft.renderer.mobMeshes.values()]
      .filter((m) => m.userData.eraStyle)
      .map((m) => m.userData.eraStyle),
  );
  expect(pastMeshes.length).toBeGreaterThan(0);
  await page.evaluate(async () => {
    const { B } = await import("/src/data.js");
    dcsmcraft.world.set(6, 200, 6, B.amber_block);
  });
  await travel(page, "future");
  const future = await observe(page, "future");
  await page.waitForFunction(() => dcsmcraft.renderer.meshes.size > 8);
  await page.waitForFunction(() => dcsmcraft.renderer.streamSettled, null, {
    timeout: 90000,
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: out + "/cyberpunk-city.png" });
  await page.evaluate(async () => {
    const { B } = await import("/src/data.js");
    dcsmcraft.world.set(6, 200, 6, B.chrome_block);
  });
  const id = await page.evaluate(async () => {
    await dcsmcraft.save();
    return dcsmcraft.id;
  });
  await page.evaluate((id) => dcsmcraft.loadWorld(id), id);
  await page.waitForFunction(() => dcsmcraft.running);
  expect(await page.evaluate(() => dcsmcraft.world.era)).toBe("future");
  await travel(page, "present");
  expect(
    await page.evaluate(
      async () =>
        dcsmcraft.world.get(6, 200, 6) ===
        (await import("/src/data.js")).B.gold_block,
    ),
  ).toBe(true);
  await travel(page, "past");
  expect(
    await page.evaluate(
      async () =>
        dcsmcraft.world.get(6, 200, 6) ===
        (await import("/src/data.js")).B.amber_block,
    ),
  ).toBe(true);
  await travel(page, "future");
  expect(
    await page.evaluate(
      async () =>
        dcsmcraft.world.get(6, 200, 6) ===
        (await import("/src/data.js")).B.chrome_block,
    ),
  ).toBe(true);
  expect(
    await page.evaluate(
      () => dcsmcraft.inventory.slots.find((s) => s?.id === "diamond").count,
    ),
  ).toBe(7);
  expect(errors).toEqual([]);
  writeFileSync(
    out + "/travel-and-visuals.json",
    JSON.stringify(
      {
        past,
        future,
        pastMeshes,
        independentBuildsRestored: true,
        eraSurvivesReload: true,
        inventoryPreserved: true,
        errors,
      },
      null,
      2,
    ),
  );
});
test("new chrome bow renders, fires recoverable chrome arrows, and era portals refuse entry before consuming Eyes", async ({
  page,
}) => {
  const errors = await boot(page);
  await travel(page, "future");
  const result = await page.evaluate(async () => {
    const g = dcsmcraft,
      { makeStack } = await import("/src/data.js"),
      { enterEnd, useEndItem } = await import("/src/end-runtime.js"),
      { travel, selectRealm } = await import("/src/realms.js"),
      { useEditionWeapon, releaseEditionWeapon } =
        await import("/src/edition-combat.js");
    g.mode = "survival";
    g.inventory.slots[0] = makeStack("chrome_bow");
    g.inventory.slots[1] = makeStack("chrome_arrow", 3);
    g.inventory.selected = 0;
    useEditionWeapon(g);
    g.player.editionDraw.start -= 1.1;
    releaseEditionWeapon(g);
    const arrow = g.hostileProjectiles.at(-1);
    g.mode = "creative";
    const shot = {
      ammo: arrow.ammo,
      damage: arrow.damage,
      recoverable: arrow.recoverable,
      remaining: g.inventory.slots[1].count,
    };
    g.inventory.slots[0] = makeStack("ender_eye", 3);
    const denied = [
      enterEnd(g),
      selectRealm(g, "end"),
      selectRealm(g, "cinderwild"),
      travel(g, { x: 0, y: 199, z: 0, axis: "x" }),
    ];
    useEndItem(g);
    const eyes = g.inventory.held.count;
    g.inventory.slots[0] = makeStack("chrome_bow");
    return { shot, denied, eyes, dimension: g.dimension, era: g.world.era };
  });
  expect(result.shot).toEqual({
    ammo: "chrome_arrow",
    damage: 9,
    recoverable: true,
    remaining: 2,
  });
  expect(result.denied).toEqual([false, false, false, false]);
  expect(result.eyes).toBe(3);
  await page.waitForTimeout(500);
  await page.screenshot({ path: out + "/chrome-bow.png" });
  expect(errors).toEqual([]);
  writeFileSync(
    out + "/chrome-and-portals.json",
    JSON.stringify({ ...result, errors }, null, 2),
  );
});
test("ruined chest opens in game and remains empty after durable reload; present End travel still works", async ({
  page,
}) => {
  const errors = await boot(page);
  const s = await page.evaluate(async () => {
    const g = dcsmcraft,
      { ruinedPortalSite } = await import("/src/ruined-portals.js");
    let s;
    outer: for (let z = -12; z <= 12; z++)
      for (let x = -12; x <= 12; x++) {
        s = ruinedPortalSite(g.world, x, z);
        if (s) break outer;
      }
    const p = { x: s.x + 3, y: s.y, z: s.z + 2 };
    g.world.get(p.x, p.y, p.z);
    Object.assign(g.player, {
      x: p.x,
      y: p.y,
      z: p.z + 3,
      flying: true,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: 0,
      pitch: -0.1,
    });
    g.inventory.slots.fill(null);
    g.lastPlace = -100;
    g.target = {
      ...p,
      id: g.world.get(p.x, p.y, p.z),
      distance: 3,
      normal: { x: 0, y: 0, z: 1 },
    };
    g.use();
    return { ...s, key: `${p.x},${p.y},${p.z}` };
  });
  await expect(page.locator("#overlay")).toContainText("Chest");
  await page.screenshot({ path: out + "/ruined-portal-chest.png" });
  const loot = await page.evaluate(async (s) => {
    const g = dcsmcraft,
      c = g.world.containers[s.key],
      loot = c.slots.filter(Boolean);
    for (const stack of loot) g.inventory.add(stack);
    c.slots.fill(null);
    g.resume();
    await g.save();
    return loot;
  }, s);
  expect(loot[0].id).toBe("obsidian");
  expect(loot[0].count).toBeLessThanOrEqual(3);
  const id = await page.evaluate(() => dcsmcraft.id);
  await page.evaluate((id) => dcsmcraft.loadWorld(id), id);
  await page.waitForFunction(() => dcsmcraft.running);
  expect(
    await page.evaluate(
      (s) => dcsmcraft.world.containers[s.key].slots.every((v) => !v),
      s,
    ),
  ).toBe(true);
  const end = await page.evaluate(async () => {
    const { enterEnd, leaveEnd } = await import("/src/end-runtime.js");
    const { selectRealm } = await import("/src/realms.js");
    const entered = enterEnd(dcsmcraft),
      dimension = dcsmcraft.dimension;
    selectRealm(dcsmcraft, "overworld");
    return { entered, dimension, returned: dcsmcraft.dimension };
  });
  expect(end).toEqual({
    entered: true,
    dimension: "end",
    returned: "overworld",
  });
  expect(errors).toEqual([]);
  writeFileSync(
    out + "/ruins-and-present.json",
    JSON.stringify(
      { site: s, loot, emptyChestSurvivesReload: true, end, errors },
      null,
      2,
    ),
  );
});
