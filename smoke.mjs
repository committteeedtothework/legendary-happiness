import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const exe = resolve(process.argv[2]);
const windows = process.platform === "win32";
const profile = mkdtempSync(join(tmpdir(), "dcsmcraft-239-smoke-"));
const args = [
  "--remote-debugging-port=9314", "--remote-debugging-address=127.0.0.1",
  "--disable-background-networking",
  "--enable-logging",
  "--log-file=" + join(profile, "electron.log"),
  "--remote-allow-origins=http://127.0.0.1:9314",
];
if (windows) args.push("--use-angle=d3d11-warp", "--enable-unsafe-swiftshader");
else args.push("--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ozone-platform=headless");
const app = spawn(exe, args, {
  stdio: ["ignore", "ignore", "inherit"],
  env: {
    ...process.env,
    DCSMCRAFT_USER_DATA: profile,
    ELECTRON_ENABLE_LOGGING: "1",
    XDG_CACHE_HOME: join(profile, "cache"),
    XDG_CONFIG_HOME: join(profile, "config"),
  },
});
app.on("error", error => { console.error(error); process.exitCode = 1; });
app.on("exit", (code, signal) => console.log(`Desktop process exited with ${code ?? signal}`));

async function waitFor(check, label, limit = 90000) {
  const start = Date.now();
  while (Date.now() - start < limit) {
    const result = await check();
    if (result) return result;
    await delay(300);
  }
  throw new Error(`Timed out waiting for ${label}`);
}
let ws;
try {
  let lastConnectionError;
  ws = await waitFor(async () => {
    try {
      const result = await fetch("http://127.0.0.1:9314/json/list");
      if (!result.ok) return null;
      const target = (await result.json()).find(page => page.url.startsWith("dcsmcraft://"));
      if (!target) return null;
      console.log("Windows game window announced: " + target.title);
      const address = new URL(target.webSocketDebuggerUrl);
      address.hostname = "127.0.0.1";
      return await new Promise((done, reject) => {
        const candidate = new WebSocket(address);
        const timeout = setTimeout(() => {
          candidate.close();
          reject(Error("WebSocket connection timed out"));
        }, 5000);
        candidate.addEventListener("open", () => {
          clearTimeout(timeout);
          done(candidate);
        }, { once: true });
        candidate.addEventListener("error", event => {
          clearTimeout(timeout);
          reject(Error(event.message || "WebSocket connection refused"));
        }, { once: true });
      });
    } catch (error) {
      const message = error.cause?.message || error.message;
      if (message !== lastConnectionError) console.log(`Waiting for desktop connection: ${message}`);
      lastConnectionError = message;
      return null;
    }
  }, "the offline Electron game window");
  let nextId = 0;
  const callbacks = new Map();
  const exceptions = [];
  ws.addEventListener("message", message => {
    const event = JSON.parse(message.data);
    if (event.method === "Runtime.exceptionThrown")
      exceptions.push(event.params.exceptionDetails.text);
    const callback = callbacks.get(event.id);
    if (callback) {
      callbacks.delete(event.id);
      callback(event);
    }
  });
  async function request(method, params = {}) {
    const id = ++nextId;
    const answer = await new Promise(resolveAnswer => {
      callbacks.set(id, resolveAnswer);
      ws.send(JSON.stringify({ id, method, params }));
    });
    if (answer.error) throw Error(answer.error.message);
    return answer.result;
  }
  await request("Runtime.enable");
  async function evaluate(expression) {
    const result = await request("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }
  await waitFor(() => evaluate("window.dcsmcraft?.initialized"), "game initialization");
  if (!(await evaluate("document.querySelector('[data-action=quit-desktop]') !== null")))
    throw new Error("Portable desktop integration is missing");
  await evaluate(`Object.assign(dcsmcraft.settings, {
    graphics: 1, renderDistance: 2, distantTerrain: false, volume: 0, frameLimit: 24,
  }); dcsmcraft.renderer.applyGraphics(); document.querySelector('[data-action=create]').click();`);
  await evaluate(`document.querySelector('[name=seed]').value = 'Wildflower';
    document.querySelector('[name=mode][value=creative]').click();
    document.querySelector('[data-action=start-world]').click();`);
  await waitFor(() => evaluate("dcsmcraft.running && dcsmcraft.ui.screen === 'play'"), "prepared world", 180000);
  await evaluate(`const g = dcsmcraft;
    g.rules.doMobSpawning = false;
    g.entities.length = 0;
    const block = g.world.get(g.player.x, g.player.y - 1, g.player.z);
    const height = 180;
    for (let x = -12; x <= 20; x++)
      for (let z = -16; z <= 16; z++) g.world.set(x, height - 1, z, block || 1);
    Object.assign(g.player, { x: 4.5, y: height, z: 4.5, yaw: 0, pitch: 0, vx: 0, vz: 0, vy: 0, fallStart: height });
    g.pause(); document.querySelector('[data-action=psychic-menu]').click();
    document.querySelector('[data-action=psychic-consult]').click();
    document.querySelector('[data-action=psychic-abilities]').click();
    document.querySelector('[data-action=psychic-preview][data-psychic-id=serizawa]').click();
    document.querySelector('[data-action=psychic-discipline][data-psychic-id=serizawa]').click();`);
  if (!(await evaluate(`document.querySelector('.psi-moves').textContent.includes('Canopy Break') &&
      getComputedStyle(document.querySelector('.psi-heading h2')).fontFamily.includes('DCSFrontiers')`)))
    throw new Error("The released moveset or typeface is missing");
  await evaluate(`document.querySelector('[data-action=psychic-quick][data-psychic-id=umbrella]').click();`);
  await waitFor(() => evaluate("dcsmcraft.player.psychic.guard > 0 && dcsmcraft.renderer.psychicVisuals.ribbons.count > 0"), "cast and its effects");
  await evaluate(`dcsmcraft.pause(); document.querySelector('[data-action=encounters]').click();
    document.querySelector('[data-action=summon-encounter][data-encounter=divine_dimple]').click();`);
  await waitFor(() => evaluate(`dcsmcraft.entities.some(e => e.type === 'divine_dimple' && e.psiPattern === 'tendrils') &&
    !document.getElementById('psychic-boss-hud').hidden &&
    dcsmcraft.renderer.psychicVisuals.warnings.count > 0`), "Divine Tree attack and telegraph", 60000);
  if (exceptions.length) throw new Error(exceptions.join("\n"));
  console.log("Portable game launched offline, generated a world, cast Umbrella Field, and showed the Divine Tree attack and HUD.");
} finally {
  ws?.close();
  const log = join(profile, "electron.log");
  if (existsSync(log))
    console.log(readFileSync(log, "utf8").split(/\n/).filter(line => /ERROR|FATAL|ANGLE|DevTools/.test(line)).slice(-24).join("\n"));
  if (windows && app.pid) spawnSync("taskkill", ["/PID", String(app.pid), "/T", "/F"], { stdio: "ignore" });
  else app.kill();
}
