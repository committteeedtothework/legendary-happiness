import { _electron, chromium } from "playwright";
import {
  readFileSync,
  statSync,
  createReadStream,
  mkdirSync,
  mkdtempSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
const out = resolve("artifacts/verification-2.35.0/launcher");
mkdirSync(out, { recursive: true });
const cache =
    process.env.DCSMCRAFT_ARCHIVE_FIXTURES || "/tmp/dcsmcraft-launcher-history",
  bundled = JSON.parse(readFileSync("launcher/catalog.json")),
  raw = bundled
    .map((r) => ({
      tag_name: r.tag,
      name: r.name,
      body: r.notes,
      published_at: r.publishedAt,
      assets: r.downloads.map((p) => ({
        name: p.name,
        browser_download_url: p.url,
        size: p.size,
        digest: p.sha256 ? "sha256:" + p.sha256 : null,
      })),
    }))
    .filter(
      (r) =>
        r.tag_name !== "v" + JSON.parse(readFileSync("package.json")).version,
    ),
  version = JSON.parse(readFileSync("package.json")).version,
  errors = [],
  requests = [],
  map = new Map();
let releases = [...raw];
for (const tag of ["v1.4.1", "v2.0.0", "v2.7.18"]) {
  const r = bundled.find((r) => r.tag === tag),
    p =
      r.downloads.find((p) => p.kind === "html-zip") ||
      r.downloads.find((p) => p.kind === "html");
  const file = join(cache, tag + "-" + p.name);
  assert.ok(existsSync(file), "Prepare archived fixture " + file);
  map.set(new URL(p.url).pathname, file);
}
const current = resolve("dist/DCSMCRAFT-Standalone.html"),
  currentHash = createHash("sha256")
    .update(readFileSync(current))
    .digest("hex"),
  currentName = "DCSMCRAFT-Standalone-v" + version + ".html",
  currentPath =
    "/committteeedtothework/legendary-happiness/releases/download/v" +
    version +
    "/" +
    currentName;
map.set(currentPath, current);
const server = createServer((q, r) => {
  const u = new URL(q.url, "http://local");
  if (u.pathname === "/releases") {
    r.setHeader("Content-Type", "application/json");
    return r.end(JSON.stringify(releases));
  }
  const file = map.get(u.pathname);
  if (!file) {
    r.statusCode = 404;
    return r.end("Missing fixture");
  }
  const size = statSync(file).size,
    offset = Number(q.headers.range?.match(/\d+/)?.[0] || 0);
  requests.push({ path: u.pathname, offset });
  r.statusCode = offset ? 206 : 200;
  r.setHeader("Content-Length", size - offset);
  if (offset)
    r.setHeader("Content-Range", `bytes ${offset}-${size - 1}/${size}`);
  createReadStream(file, { start: offset }).pipe(r);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const endpoint = "http://127.0.0.1:" + server.address().port,
  profile = mkdtempSync(join(tmpdir(), "dcsm-library-native-"));
const testCatalog = join(profile, "test-catalog.json");
writeFileSync(
  testCatalog,
  JSON.stringify(bundled.filter((r) => r.tag !== "v" + version)),
);
let app, page, gameBrowser, gamePage;
const installed = [],
  saved = [];
async function launch() {
  app = await _electron.launch({
    executablePath: resolve("dist/launcher/linux-unpacked/electron"),
    args: [
      "--no-sandbox",
      "--ozone-platform=headless",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
    env: {
      ...process.env,
      DCSMCRAFT_LAUNCHER_DATA: profile,
      DCSMCRAFT_LAUNCHER_TESTING: "1",
      DCSMCRAFT_LAUNCHER_FIXTURE: endpoint,
      DCSMCRAFT_LAUNCHER_TEST_CATALOG: testCatalog,
      DCSMCRAFT_LAUNCHER_TEST_GAME_PORT: "5188",
    },
    timeout: 30000,
  });
  page = await app.firstWindow();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 820 });
  await page.waitForFunction(
    () => document.querySelector("#release-picker").options.length >= 72,
  );
}
async function connect() {
  for (let i = 0; i < 100; i++) {
    try {
      gameBrowser = await chromium.connectOverCDP("http://127.0.0.1:5188", {
        timeout: 1500,
      });
      gamePage = gameBrowser.contexts()[0].pages()[0];
      if (gamePage) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  assert.ok(gamePage, "Game executable did not expose its test connection");
  gamePage.on("pageerror", (e) => errors.push(e.message));
  await gamePage.waitForFunction(
    () => window.dcsmcraft?.store && window.dcsmcraft?.ui,
    null,
    { timeout: 180000 },
  );
  await gamePage.waitForFunction(
    () =>
      document.querySelector("[data-action=create]") || dcsmcraft.initialized,
    null,
    { timeout: 180000 },
  );
}
async function play(tag, id) {
  if (!id) {
    await page.locator("#release-picker").selectOption(tag);
    await page.locator("#play-button").click();
  } else await page.evaluate((id) => dcsmcraftLauncher.play(id), id);
  await connect();
  return await page.evaluate(
    (tag) =>
      dcsmcraftLauncher
        .state()
        .then((s) => s.installations.find((i) => i.tag === tag && i.running)),
    tag,
  );
}
async function closeGame(id) {
  await gamePage.evaluate(() => dcsmcraftDesktop.quit());
  await page.waitForFunction(
    async (id) =>
      !(await dcsmcraftLauncher.state()).installations.find((i) => i.id === id)
        ?.running,
    id,
    { timeout: 90000 },
  );
  try {
    await gameBrowser.close();
  } catch {}
  gameBrowser = null;
  gamePage = null;
}
try {
  await launch();
  await page.waitForTimeout(500);
  await page.screenshot({ path: out + "/launcher-play.png" });
  for (const tag of ["v1.4.1", "v2.0.0", "v2.7.18"]) {
    console.log("Installing and launching", tag);
    const installation = await play(tag);
    assert.ok(installation?.installed);
    installed.push({
      tag,
      id: installation.id,
      record: installation.installRecord,
    });
    const initial = await gamePage.evaluate(async () => {
      const g = dcsmcraft;
      const list = await g.store.list();
      return { worldCount: list.length };
    });
    assert.equal(initial.worldCount, 0, "Profiles must be independent");
    await gamePage.evaluate(
      (tag) =>
        dcsmcraft.newWorld({
          name: "Launcher " + tag,
          seed: "Launcher historical " + tag,
          mode: "creative",
          difficulty: "peaceful",
        }),
      tag,
    );
    await gamePage.waitForFunction(() => dcsmcraft.running, null, {
      timeout: 120000,
    });
    const save = await gamePage.evaluate(async () => {
      const g = dcsmcraft;
      g.world.set(4, 190, 4, 3);
      g.pause?.();
      await g.save();
      if (g.saving?.then) await g.saving;
      return { id: g.id, seed: g.world.seed, block: g.world.get(4, 190, 4) };
    });
    assert.equal(save.block, 3);
    saved.push({ tag, ...save });
    await gamePage.screenshot({ path: out + "/historical-" + tag + ".png" });
    await closeGame(installation.id);
  }
  console.log("Discovering a future published version");
  releases = [
    {
      tag_name: "v" + version,
      name: "DCSMCRAFT " + version,
      body: "Pixel artwork and version launcher update.",
      published_at: new Date().toISOString(),
      assets: [
        {
          name: currentName,
          browser_download_url: "https://github.com" + currentPath,
          size: statSync(current).size,
          digest: "sha256:" + currentHash,
        },
      ],
    },
    ...raw,
  ];
  await page.locator("[data-action=refresh]").first().click();
  await page.waitForFunction(
    (v) =>
      [...document.querySelector("#release-picker").options].some(
        (o) => o.value === "v" + v,
      ),
    version,
  );
  const modern = await play("v" + version);
  assert.ok(modern.installed);
  await gamePage.evaluate(() =>
    dcsmcraft.newWorld({
      name: "Current pixel world",
      seed: "Current launcher world",
      mode: "creative",
      difficulty: "peaceful",
    }),
  );
  await gamePage.waitForFunction(() => dcsmcraft.running, null, {
    timeout: 120000,
  });
  await gamePage.screenshot({ path: out + "/current-version.png" });
  await closeGame(modern.id);
  const old = installed[0],
    before = requests.length;
  await page.evaluate((id) => dcsmcraftLauncher.remove(id), old.id);
  assert.ok(existsSync(join(profile, "installations", old.id, "worlds")));
  await page.evaluate((id) => dcsmcraftLauncher.install(id), old.id);
  assert.equal(
    requests.length,
    before,
    "A verified cached download should be reused",
  );
  await app.close();
  await launch();
  await page.evaluate(() =>
    dcsmcraftLauncher.settings({ checkOnStartup: false }),
  );
  await new Promise((r) => server.close(r));
  await page.evaluate(() => dcsmcraftLauncher.refresh().catch(() => {}));
  await play(old.tag, old.id);
  const worlds = await gamePage.evaluate(() => dcsmcraft.store.list());
  assert.ok(
    worlds.some((w) => w.id === saved[0].id),
    "Historical world disappeared",
  );
  await gamePage.evaluate((id) => dcsmcraft.loadWorld(id), saved[0].id);
  await gamePage.waitForFunction(() => dcsmcraft.running);
  assert.equal(
    await gamePage.evaluate(() => dcsmcraft.world.get(4, 190, 4)),
    3,
  );
  await closeGame(old.id);
  assert.deepEqual(errors, []);
  const state = await page.evaluate(() => dcsmcraftLauncher.state());
  assert.equal(state.offline, true);
  writeFileSync(
    out + "/native-installations.json",
    JSON.stringify(
      {
        pastVersions: installed,
        discoveredNewVersion: "v" + version,
        newVersionLaunched: true,
        separateExecutables: true,
        separateWorldProfiles: true,
        worldsPreservedByRemoveReinstall: true,
        verifiedCacheReused: true,
        offlinePlayAfterLauncherRestart: true,
        oldWorldSurvivesRelaunch: true,
        saved,
        requests,
        errors,
        nativeWindowsExecutionTested: false,
      },
      null,
      2,
    ),
  );
  console.log(
    "Historical and current executables, profiles, save/relaunch, cache, new-release discovery and offline play passed",
  );
} catch (e) {
  writeFileSync(
    out + "/native-failure.json",
    JSON.stringify(
      { message: e.message, errors, requests, installed },
      null,
      2,
    ),
  );
  try {
    await page.screenshot({ path: out + "/failure-launcher.png" });
    if (gamePage)
      await gamePage.screenshot({ path: out + "/failure-game.png" });
  } catch {}
  throw e;
} finally {
  try {
    if (gamePage) await gamePage.evaluate(() => dcsmcraftDesktop.quit());
  } catch {}
  try {
    await gameBrowser?.close();
  } catch {}
  try {
    await app?.close();
  } catch {}
  server.closeAllConnections();
  server.close();
}
