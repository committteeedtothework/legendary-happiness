// Reproducible real-GLB visual/occlusion check. No embed/prebuild or asset writes.
// node scripts/shadow-pose-check.mjs [/tmp/shadow-pose-proof]
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const output = resolve(process.argv[2] || "/tmp/shadow-pose-proof");
await mkdir(output, { recursive: true });
const server = await createServer({
  configFile: false,
  root: new URL("../", import.meta.url).pathname,
  server: { host: "127.0.0.1", port: 0 },
});
await server.listen();
const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({ viewport: { width: 900, height: 820 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.route(origin + "/", (r) =>
    r.fulfill({ contentType: "text/html", body: "<body style='margin:0'>" }),
  );
  await page.goto(origin + "/");
  await page.evaluate(async () => {
    const T = await import("/node_modules/three/build/three.module.js");
    const { ShadowAvatar, loadShadowModel } =
      await import("/src/shadow-model.js");
    const renderer = new T.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(900, 820);
    renderer.setClearColor(0x596573);
    document.body.append(renderer.domElement);
    const scene = new T.Scene();
    scene.add(new T.HemisphereLight(0xffffff, 0x808080, 2.5));
    const key = new T.DirectionalLight(0xffffff, 2.5);
    key.position.set(2, 4, 5);
    scene.add(key);
    const avatar = new ShadowAvatar(await loadShadowModel(), renderer, 1);
    scene.add(avatar.root, avatar.ground);
    const floor = new T.Mesh(
      new T.PlaneGeometry(20, 20),
      new T.MeshBasicMaterial({ color: 0x737c86 }),
    );
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    const camera = new T.PerspectiveCamera(32, 900 / 820, 0.01, 40);
    const s = {
      player: { x: 0, y: 0, z: 0, yaw: 0, speed: 0, vy: 0 },
      action: "idle",
      stage: "chase",
      time: 0,
      age: 0,
      actionAge: 0,
      invulnerable: 0,
    };
    const view = (face = false, side = false) => {
      camera.position.set(
        side ? 4 : 0,
        face ? 1.65 : 1.8,
        face ? 2 : side ? 3 : 5.2,
      );
      camera.lookAt(0, face ? 1.64 : 1.05, 0);
      renderer.render(scene, camera);
    };
    for (let i = 0; i < 90; i++) avatar.frame(s);
    window.shadowProof = { T, renderer, scene, camera, avatar, s, view };
  });
  // Count visible fragments of the actual two skinned eye surfaces, with the
  // original fur/eyelids still writing depth. A uniform/visibility test alone
  // could pass while the eyes remained completely occluded.
  const eyePixels = async (closed) =>
    page.evaluate((closed) => {
      const { T, avatar, renderer, scene, camera, view } = window.shadowProof;
      const lids = Object.values(avatar.bones).filter((b) =>
        /^EyelidBase_/.test(b.name),
      );
      if (closed)
        for (const b of lids) b.rotateZ(/T\d*_/.test(b.name) ? 0.55 : -0.34);
      const saved = [];
      scene.traverse((o) => {
        if (!o.isMesh) return;
        saved.push([o, o.material]);
        o.material = new T.MeshBasicMaterial({
          color: /eyeL$/.test(o.material.name)
            ? 0xff0000
            : /eyeR$/.test(o.material.name)
              ? 0x00ff00
              : 0x000000,
          side: T.DoubleSide,
        });
      });
      const target = new T.WebGLRenderTarget(900, 820);
      view(true);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      const pixels = new Uint8Array(900 * 820 * 4);
      renderer.readRenderTargetPixels(target, 0, 0, 900, 820, pixels);
      let left = 0,
        right = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] > 240 && pixels[i + 1] < 5) left++;
        if (pixels[i + 1] > 240 && pixels[i] < 5) right++;
      }
      renderer.setRenderTarget(null);
      target.dispose();
      for (const [o, material] of saved) {
        o.material.dispose();
        o.material = material;
      }
      view(true);
      return { left, right };
    }, closed);
  const closed = await eyePixels(true);
  await page.screenshot({ path: resolve(output, "shadow-eyes-closed.png") });
  await page.evaluate(() => {
    const { avatar, s, view } = shadowProof;
    avatar.frame(s); // restores the corrected open-lid rest pose
    view(true);
  });
  const open = await eyePixels(false);
  await page.screenshot({ path: resolve(output, "shadow-eyes-open.png") });
  assert.ok(
    open.left > 1500 && open.right > 1500,
    JSON.stringify({ closed, open }),
  );
  assert.ok(open.left > closed.left * 4 && open.right > closed.right * 4);
  for (const [name, action, speed, vy, age, side] of [
    ["idle", "idle", 0, 0, 0, false],
    ["skate", "skate", 19, 0, 0, true],
    ["jump", "jump", 12, 8, 0, true],
    ["homing", "homing", 19, 0, 0, true],
    ["grind", "grind", 12, 0, 0, true],
    ["slide", "slide", 8, 0, 0, true],
    ["victory-watch", "idle", 0, 0, 2, false],
    ["victory-triumph", "idle", 0, 0, 6, false],
  ]) {
    await page.evaluate(
      ({ action, speed, vy, age, side }) => {
        const { avatar, s, view } = shadowProof;
        Object.assign(s, { action, stage: age ? "victory" : "chase", age });
        Object.assign(s.player, { speed, vy });
        for (let i = 0; i < 60; i++) {
          s.time += 1 / 60;
          avatar.frame(s);
        }
        view(false, side);
      },
      { action, speed, vy, age, side },
    );
    await page.screenshot({ path: resolve(output, `shadow-${name}.png`) });
  }
  assert.deepEqual(errors, []);
  const proof = { closed, open, browserErrors: errors, output };
  await writeFile(
    resolve(output, "proof.json"),
    JSON.stringify(proof, null, 2) + "\n",
  );
  console.log(JSON.stringify(proof, null, 2));
} finally {
  await browser?.close();
  await server.close();
}
