import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const exe = resolve(process.argv[2]);
const windows = process.platform === "win32";
const profile = mkdtempSync(join(tmpdir(), "dcsmcraft-240-smoke-"));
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
      console.log("Desktop game window: " + target.title);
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
  const ids = JSON.parse(readFileSync(new URL("block-ids.json",import.meta.url),"utf8"));
  const checked = await evaluate(`(async () => {
    const b = ${JSON.stringify(ids)}, g = dcsmcraft;
    g.rules.doMobSpawning = false;
    for(let x=1;x<9;x++)for(let z=1;z<9;z++)g.world.set(x,199,z,b.stone);
    Object.assign(g.player,{x:5.5,y:200,z:7.5,food:12,vx:0,vy:0,vz:0});
    const use = (x,z) => {
      g.lastPlace = -10;
      g.target = {x,y:200,z,id:g.world.get(x,200,z),normal:{x:0,y:1,z:0}};
      g.use();
    };
    g.world.set(5,200,5,b.ender_chest);
    use(5,5);
    if(g.ui.container?.slots.length!==27)throw Error("Ender Chest did not open");
    g.ui.container.slots[0]={id:"diamond",count:3};
    g.closeInventory();
    g.world.set(6,200,5,b.composter);
    g.inventory.slots[g.inventory.selected]={id:"pumpkin_pie",count:7};
    for(let n=0;n<7;n++)use(6,5);
    g.world.set(4,200,5,b.cake);
    use(4,5);
    g.world.set(2,200,4,b.lever_on);
    g.world.set(3,200,4,b.redstone_wire);
    g.world.set(4,200,4,b.redstone_lamp);
    g.world.simulate(g.player);
    if(g.world.get(4,200,4)!==b.redstone_lamp_on)throw Error("Wire did not light the lamp");
    const id=g.id;
    await g.save();
    await g.loadWorld(id);
    return g.player.enderChest?.[0]?.count===3 &&
      g.world.get(6,200,5)===b.composter_7 && g.world.get(4,200,5)===b.cake_1 &&
      g.world.get(4,200,4)===b.redstone_lamp_on;
  })()`);
  if (!checked) throw Error("Beyond the Blocks state did not survive native save/reload.");
  if (exceptions.length) throw Error(exceptions.join("\n"));
  console.log("Native world creation, private storage, compost, cake, redstone, and save/reload passed.");

} finally {
  ws?.close();
  const log = join(profile, "electron.log");
  if (existsSync(log))
    console.log(readFileSync(log, "utf8").split(/\n/).filter(line => /ERROR|FATAL|ANGLE|DevTools/.test(line)).slice(-24).join("\n"));
  if (windows && app.pid) spawnSync("taskkill", ["/PID", String(app.pid), "/T", "/F"], { stdio: "ignore" });
  else app.kill();
}
