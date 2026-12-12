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
    graphics: 1, renderDistance: 2, distantTerrain: false, volume: .45, musicEnabled: true, musicVolume: .5, frameLimit: 24,
  }); dcsmcraft.renderer.applyGraphics(); document.querySelector('[data-action=create]').click();`);
  await evaluate(`document.querySelector('[name=seed]').value = 'Wildflower';
    document.querySelector('[name=mode][value=survival]').click();
    document.querySelector('[name=difficulty]').value = "peaceful";
    document.querySelector('[data-action=start-world]').click();`);
  await waitFor(() => evaluate("dcsmcraft.running && dcsmcraft.ui.screen === 'play'"), "prepared world", 180000);
  await request("Input.dispatchKeyEvent", { type: "rawKeyDown", code: "F5", key: "F5", windowsVirtualKeyCode: 116 });
  await request("Input.dispatchKeyEvent", { type: "keyUp", code: "F5", key: "F5", windowsVirtualKeyCode: 116 });
  await waitFor(() => evaluate("dcsmcraft.audio.music.overworld.state === 'playing'"), "Survival playlist", 60000);
  await evaluate(`window.outside = dcsmcraft.audio.music.overworld.media;
    dcsmcraft.openInventory("personal");`);
  if (!(await evaluate(`dcsmcraft.ui.screen === "inventory" && !outside.paused`)))
    throw new Error("The Survival recording paused while opening the inventory.");
  await evaluate(`dcsmcraft.closeInventory();
    const g = dcsmcraft;
    const office = { kind: "office", x: Math.floor(g.player.x), y: 180, z: Math.floor(g.player.z) };
    window.smokeOffice = office;
    g.world.settlements["psychic:office"] = office;
    g.rules.doMobSpawning = false;
    for (let x = -4; x <= 4; x++)
      for (let z = -5; z <= 3; z++) {
        g.world.set(office.x + x, 179, office.z + z, 3);
        g.world.set(office.x + x, 184 + Math.floor((5 - Math.abs(x)) / 2), office.z + z, 3);
      }
    Object.assign(g.player, { x: office.x + .5, y: 180, z: office.z - 1.5, yaw: Math.PI, pitch: 0, vx: 0, vz: 0, vy: 0, fallStart: 180 });`);
  await waitFor(() => evaluate(`dcsmcraft.audio.music.office.state === "playing" &&
    dcsmcraft.audio.music.office.media.currentTime > .3`), "the bundled office track");
  if (!(await evaluate(`window.officeTrack = dcsmcraft.audio.music.office.media;
    officeTrack.loop && Math.abs(officeTrack.duration - 140.25) < 1 && outside.paused`)))
    throw new Error("The bundled theme has the wrong duration, loop or mixing behavior.");
  await evaluate("officeTrack.currentTime = officeTrack.duration - .25");
  await waitFor(() => evaluate("officeTrack.currentTime < 2 && !officeTrack.paused"), "native office loop to zero");
  await evaluate("dcsmcraft.player.z = smokeOffice.z - 3.5");
  await waitFor(() => evaluate("dcsmcraft.audio.music.office.media === null && !outside.paused"), "office exit");
  await evaluate("dcsmcraft.player.z = smokeOffice.z - 1.5; dcsmcraft.cameraMode = 1; dcsmcraft.keys.add('ShiftLeft')");
  await waitFor(() => evaluate(`dcsmcraft.audio.music.office.media?.currentTime > .05 &&
    dcsmcraft.audio.music.office.media.currentTime < 3 &&
    dcsmcraft.audio.music.office.media !== officeTrack &&
    dcsmcraft.renderer.playerModel?.userData.pelvis.rotation.x < -.43`), "office restart and crouching pose");
  await evaluate("dcsmcraft.keys.delete('ShiftLeft')");
  await waitFor(() => evaluate("dcsmcraft.renderer.playerModel.userData.pelvis.rotation.x > -.05"), "upright pose");
  if (exceptions.length) throw new Error(exceptions.join("\n"));
  console.log("Portable played its bundled MP3 offline, looped and restarted on entry, kept playing through inventory, and animated the new crouch stance.");

} finally {
  ws?.close();
  const log = join(profile, "electron.log");
  if (existsSync(log))
    console.log(readFileSync(log, "utf8").split(/\n/).filter(line => /ERROR|FATAL|ANGLE|DevTools/.test(line)).slice(-24).join("\n"));
  if (windows && app.pid) spawnSync("taskkill", ["/PID", String(app.pid), "/T", "/F"], { stdio: "ignore" });
  else app.kill();
}
