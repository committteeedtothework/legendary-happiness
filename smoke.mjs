import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const exe = resolve(process.argv[2]);
const windows = process.platform === "win32";
const profile = mkdtempSync(join(tmpdir(), "dcsmcraft-2401-smoke-"));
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
  await request("Emulation.setDeviceMetricsOverride", {
    width:360,height:740,mobile:false,deviceScaleFactor:1,
  });
  const imported = await evaluate(`(async () => {
    const g=dcsmcraft;
    g.ui.skins();
    const canvas=document.createElement("canvas");
    canvas.width=canvas.height=64;
    const c=canvas.getContext("2d");
    c.fillStyle="#766653";c.fillRect(0,0,64,64);
    c.clearRect(40,32,16,16);c.clearRect(48,48,16,16);
    c.fillStyle="#4b9319";c.fillRect(40,16,16,16);
    c.fillStyle="#9b3074";c.fillRect(32,48,16,16);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
    const name="W".repeat(32);
    document.querySelector("#imported-slim").checked=true;
    await g.ui.importSkin(new File([blob],name+".png",{type:"image/png"}));
    const title=document.querySelector("#skin-name");
    const cycle=document.querySelector(".wardrobe-cycle");
    const next=cycle.querySelector('[data-step="1"]');
    if(title.textContent!==name || !g.ui.skinPreview?.id?.startsWith("custom-") ||
      cycle.scrollWidth>cycle.clientWidth+1 ||
      next.getBoundingClientRect().right>innerWidth)
      throw Error("A long imported skin name displaced the wardrobe controls.");
    return g.settings.skin;
  })()`);
  await request("Emulation.clearDeviceMetricsOverride");
  await evaluate(`dcsmcraft.ui.create();
    document.querySelector('[name=seed]').value = 'Wildflower';
    document.querySelector('[name=mode][value=survival]').click();
    document.querySelector('[name=difficulty]').value = "peaceful";
    document.querySelector('[data-action=start-world]').click();`);
  await waitFor(() => evaluate("dcsmcraft.running && dcsmcraft.ui.screen === 'play'"), "prepared world", 180000);
  const hands = await evaluate(`[dcsmcraft.renderer.handRig,dcsmcraft.renderer.leftHandRig].map(rig=>{
    const {image,userData}=rig.skin.map;
    const [x]=userData.rects[5];
    const offset=((image.height-1-10)*image.width+x)*4;
    return [userData.skin,...image.data.slice(offset,offset+3),rig.forearm.geometry.parameters.width];
  })`);
  if(JSON.stringify(hands)!==JSON.stringify([[imported,75,147,25,.12],[imported,155,48,116,.12]]))
    throw Error("The imported left and right hand appearance did not match its skin PNG.");
  const menu = await evaluate(`dcsmcraft.openInventory("personal"); dcsmcraft.ui.inventoryPreview?.id;`);
  if(menu!==imported) throw Error("The inventory preview lost the imported skin.");
  const onlineMenu = await evaluate(`(() => {
    dcsmcraft.pause();
    document.querySelector('[data-action=multiplayer]').click();
    return dcsmcraft.ui.screen === "multiplayer" &&
      Boolean(document.querySelector('[data-social-tab=friends]'));
  })()`);
  if (!onlineMenu) throw new Error("The unified Multiplayer interface is missing.");
  await evaluate(`(async () => {
    const g = dcsmcraft;
    g.rules.doMobSpawning = false;
    g.entities = [];
    g.drops = [];
    for (let x = -12; x <= 12; x++) for (let z = -12; z <= 12; z++) {
      g.world.set(x, 199, z, 3);
      for (let y = 200; y < 207; y++) g.world.set(x, y, z, 0);
    }
    Object.assign(g.player, {
      x: .5, y: 200, z: 3.5, yaw: 0, pitch: 0, vx: 0, vy: 0, vz: 0,
      onGround: true, health: 20, fallStart: 200,
    });
    await g.ui.summonEncounter("lord-verity");
  })()`);
  await waitFor(() => evaluate(`(() => {
    const view = dcsmcraft.renderer.verityVisuals;
    if (view.error) throw Error(view.error);
    return view.model && view.clip === "VerityDance";
  })()`), "the fitted Lord Verity encounter", 90000);
  const hat = await evaluate(`(() => {
    let textured = 0, brim = 0;
    dcsmcraft.renderer.verityVisuals.model.traverse(part => {
      if (!part.isSkinnedMesh || !part.material.map?.image?.width) return;
      textured++;
      const { position, skinIndex, skinWeight } = part.geometry.attributes;
      const head = part.skeleton.bones.findIndex(bone => bone.name === "Head");
      for (let i = 0; i < position.count; i++) {
        const x = Math.abs(position.getX(i)), y = position.getY(i);
        if (x <= .22 || y <= 2.36) continue;
        if (x >= .29 || y <= 2.41 || skinIndex.getX(i) !== head || skinWeight.getX(i) !== 1)
          throw Error("The fedora brim is too low or does not follow Verity's head.");
        brim++;
      }
    });
    return { textured, brim };
  })()`);
  if (hat.textured !== 3 || hat.brim < 500) throw Error("The updated Verity model is missing.");
  if (exceptions.length) throw new Error(exceptions.join("\n"));
  console.log("Native wardrobe, multiplayer menu, Lord Verity textures and fedora rig passed.");

} finally {
  ws?.close();
  const log = join(profile, "electron.log");
  if (existsSync(log))
    console.log(readFileSync(log, "utf8").split(/\n/).filter(line => /ERROR|FATAL|ANGLE|DevTools/.test(line)).slice(-24).join("\n"));
  if (windows && app.pid) spawnSync("taskkill", ["/PID", String(app.pid), "/T", "/F"], { stdio: "ignore" });
  else app.kill();
}
