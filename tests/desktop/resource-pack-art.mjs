import { resolve } from "node:path";
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright"),
  out = resolve("artifacts/verification-2.36.0");
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    headless: true,
    args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
  }),
  page = await browser.newPage({ viewport: { width: 1600, height: 1000 } }),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (/Shader Error|GL_INVALID|WebGLProgram/.test(m.text()))
    errors.push(m.text());
});
await page.route("**/art-proof", (r) =>
  r.fulfill({
    contentType: "text/html",
    body: '<body style="margin:0;background:#282e26"></body>',
  }),
);
await page.goto(
  (process.env.DCSMCRAFT_TEST_URL || "http://127.0.0.1:5181") + "/art-proof",
);
for (const pack of ["voxel", "legacy"]) {
  const audit = await page.evaluate(async (pack) => {
    const { ITEMS, CREATIVE_ITEMS } = await import("/src/data.js"),
      { makeAtlas, itemIconCanvas } = await import("/src/textures.js");
    makeAtlas(pack);
    const problems = [],
      ids = Object.keys(ITEMS);
    for (const id of ids) {
      const c = itemIconCanvas(id);
      if (!c) {
        problems.push({ id, error: "missing" });
        continue;
      }
      const data = c
          .getContext("2d")
          .getImageData(0, 0, c.width, c.height).data,
        colors = new Set();
      let opaque = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] !== 0 && data[i + 3] !== 255) {
          problems.push({ id, error: "antialias" });
          break;
        }
        if (data[i + 3]) {
          opaque++;
          colors.add(data[i] + "," + data[i + 1] + "," + data[i + 2]);
        }
      }
      if (!opaque || colors.size > 32)
        problems.push({
          id,
          error: !opaque ? "empty" : "palette",
          colors: colors.size,
        });
    }
    return {
      pack,
      items: ids.length,
      creativeItems: CREATIVE_ITEMS.length,
      problems,
    };
  }, pack);
  writeFileSync(
    out + "/" + pack + "-item-audit.json",
    JSON.stringify(audit, null, 2),
  );
  if (audit.problems.length) errors.push(JSON.stringify(audit));
  const report = await page.evaluate(async (pack) => {
    const T = await import("/node_modules/three/build/three.module.js"),
      { makeAtlas, itemIconCanvas } = await import("/src/textures.js"),
      { MOB_INFO, ITEMS } = await import("/src/data.js"),
      { createMobModel } = await import("/src/models.js"),
      { createHeldModel } = await import("/src/first-person.js");
    const atlas = makeAtlas(pack),
      renderer = new T.WebGLRenderer({
        antialias: false,
        preserveDrawingBuffer: true,
      });
    renderer.setSize(300, 252);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.setClearColor("#424c3c");
    document.body.replaceChildren();
    Object.assign(document.body.style, {
      padding: "24px",
      font: "18px monospace",
      color: "#f0f1dd",
    });
    const title = document.createElement("h1");
    title.textContent =
      "DCSMCRAFT · " +
      pack.toUpperCase() +
      " RESOURCE PACK · STAGED MODEL GALLERY";
    document.body.append(title);
    const grid = document.createElement("div");
    Object.assign(grid.style, {
      display: "grid",
      gridTemplateColumns: "repeat(5,1fr)",
      gap: "10px",
    });
    document.body.append(grid);
    const ids = [
      "cow",
      "zombie",
      "tiger",
      "polar_bear",
      "villager",
      "triceratops",
      "pteranodon",
      "chrome_sentinel",
      "dread_knight",
      "watcher",
      "devin_sword",
      "hellfire_spear",
      "matthew_dual_pistols",
      "diamond_pickaxe",
      "chrome_bow",
    ];
    const models = [];
    for (const id of ids) {
      const creature = !!MOB_INFO[id],
        m = creature
          ? createMobModel({ type: id })
          : createHeldModel(id, atlas),
        scene = new T.Scene();
      scene.add(m, new T.HemisphereLight("#f4f7ff", "#5b6046", 2));
      const sun = new T.DirectionalLight("#fff2d3", 2);
      sun.position.set(-3, 8, -5);
      scene.add(sun);
      m.updateMatrixWorld(true);
      const bounds = new T.Box3().setFromObject(m),
        center = bounds.getCenter(new T.Vector3()),
        size = bounds.getSize(new T.Vector3()),
        extent = Math.max(size.x, size.y, size.z, 1) * 0.65,
        cam = new T.OrthographicCamera(
          (-extent * 300) / 252,
          (extent * 300) / 252,
          extent,
          -extent,
          0.01,
          200,
        );
      cam.position
        .copy(center)
        .add(new T.Vector3(-4, 2.2, creature ? -6 : 6).multiplyScalar(extent));
      cam.lookAt(center);
      renderer.render(scene, cam);
      const div = document.createElement("div"),
        img = document.createElement("img"),
        label = document.createElement("div");
      img.src = renderer.domElement.toDataURL();
      img.style.width = "100%";
      img.style.imageRendering = "pixelated";
      label.textContent = MOB_INFO[id]?.name || ITEMS[id]?.name || id;
      label.style.padding = "8px";
      div.style.background = "#424c3c";
      div.append(img, label);
      grid.append(div);
      models.push({
        id,
        style: m.userData.resourcePack || "legacy",
        bounds: [...bounds.min.toArray(), ...bounds.max.toArray()],
      });
    }
    const icons = [];
    for (const id of [
      "grass",
      "stone",
      "log",
      "planks",
      "cobble",
      "coal_ore",
      "diamond_ore",
      "amber_shard",
      "circuit_board",
      "time_stone",
    ]) {
      const canvas = itemIconCanvas(id),
        div = document.createElement("div"),
        img = document.createElement("img");
      if (canvas) {
        img.src = canvas.toDataURL();
        Object.assign(img.style, {
          width: "96px",
          height: "96px",
          imageRendering: "pixelated",
        });
        div.append(img);
        const label = document.createElement("div");
        label.textContent = ITEMS[id]?.name || id;
        div.append(label);
        grid.append(div);
      }
      icons.push(id);
    }
    renderer.dispose();
    return { pack, models, icons };
  }, pack);
  await page.screenshot({
    path: out + "/" + pack + "-gallery.png",
    fullPage: true,
  });
  writeFileSync(
    out + "/" + pack + "-gallery.json",
    JSON.stringify(report, null, 2),
  );
}
await browser.close();
writeFileSync(out + "/gallery-errors.json", JSON.stringify(errors));
console.log(errors);
if (errors.length) process.exitCode = 1;
