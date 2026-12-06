import { resolve } from "node:path";
import { createRequire } from "node:module";
import { writeFileSync, mkdirSync } from "node:fs";
const require = createRequire(import.meta.url),
  { chromium } = require("playwright"),
  root = resolve("."),
  out = root + "/artifacts/verification-2.35.0/art";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
    headless: true,
    args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
  }),
  page = await browser.newPage({ viewport: { width: 1600, height: 850 } }),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (/Shader Error|GL_INVALID|WebGLProgram/.test(m.text()))
    errors.push(m.text());
});
await page.route("**/art-proof", (r) =>
  r.fulfill({
    contentType: "text/html",
    body: '<!doctype html><body style="margin:0;background:#273222"></body>',
  }),
);
await page.goto("http://127.0.0.1:5180/art-proof");
await page.evaluate(async () => {
  const T = await import("/node_modules/three/build/three.module.js"),
    { makeAtlas } = await import("/src/textures.js"),
    { B } = await import("/src/data.js"),
    { createMobModel } = await import("/src/models.js"),
    { createPlayerModel, animatePlayerModel } =
      await import("/src/player-model.js"),
    { blockArtUV } = await import("/src/block-art.js");
  const { texture } = makeAtlas("renewed"),
    renderer = new T.WebGLRenderer({
      antialias: false,
      preserveDrawingBuffer: true,
    });
  renderer.setSize(1600, 850);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.setClearColor("#7caee0");
  document.body.replaceChildren(renderer.domElement);
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(38, 1600 / 850, 0.1, 220);
  cam.position.set(18, 15, 24);
  cam.lookAt(0, 2, 0);
  scene.add(new T.HemisphereLight("#e7f4ff", "#627146", 2.8));
  const sun = new T.DirectionalLight("#fff5d9", 3);
  sun.position.set(-12, 25, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -30,
    right: 30,
    top: 28,
    bottom: -25,
  });
  scene.add(sun);
  const mats = new Map(),
    cube = new T.BoxGeometry(1, 1, 1);
  function material(id) {
    if (mats.has(id)) return mats.get(id);
    const g = cube.clone(),
      uv = g.attributes.uv;
    for (let f = 0; f < 6; f++)
      for (let i = f * 4; i < f * 4 + 4; i++) {
        const [a, b] = blockArtUV(id, f, uv.getX(i), uv.getY(i), "renewed");
        uv.setXY(i, a, b);
      }
    const m = new T.MeshLambertMaterial({ map: texture });
    mats.set(id, { g, m });
    return { g, m };
  }
  function block(x, y, z, id, sx = 1, sy = 1, sz = 1) {
    const { g, m } = material(id),
      mesh = new T.Mesh(g, m);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  }
  for (let z = -10; z <= 8; z++)
    for (let x = -12; x <= 11; x++) {
      const h = Math.max(
        0,
        Math.floor(2 + Math.sin(x * 0.24) * 1.8 + Math.cos(z * 0.27)),
      );
      if (Math.hypot(x * 0.75, z) < 12) {
        for (let y = -5; y < h; y++)
          block(x, y, z, y === h - 1 ? B.grass : y > h - 4 ? B.dirt : B.stone);
      }
    }
  function tree(x, z, h) {
    const ground = Math.max(
      0,
      Math.floor(2 + Math.sin(x * 0.24) * 1.8 + Math.cos(z * 0.27)),
    );
    for (let y = 0; y < h; y++) block(x, ground + y, z, B.log);
    for (let y = h - 2; y <= h; y++)
      for (let dz = -2; dz <= 2; dz++)
        for (let dx = -2; dx <= 2; dx++)
          if (Math.abs(dx) + Math.abs(dz) < 4)
            block(x + dx, ground + y, z + dz, B.leaves);
  }
  for (const [x, z, h] of [
    [-8, -6, 5],
    [-6, 1, 5],
    [-1, -8, 5],
    [8, -5, 6],
    [9, 3, 5],
  ])
    tree(x, z, h);
  block(-2, -5, 1, B.water, 44, 0.3, 39);
  for (let n = 0; n < 6; n++)
    block(
      -15 + n * 6,
      12 + (n % 2),
      -17 - (n % 3),
      B.snow,
      4 + (n % 2) * 3,
      0.8,
      2,
    );
  const characters = [
    ["explorer", -1, 2.0, 5],
    ["ranger", 2, 3, 3],
  ];
  for (const [s, x, y, z] of characters) {
    const model = createPlayerModel(s);
    model.position.set(
      x,
      Math.max(
        0,
        Math.floor(2 + Math.sin(x * 0.24) * 1.8 + Math.cos(z * 0.27)),
      ) - 0.5,
      z,
    );
    model.rotation.y = 3.65;
    model.scale.setScalar(2.1);
    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    scene.add(model);
  }
  for (const [type, x, y, z, scale] of [
    ["triceratops", -4, 2, 4, 1.3],
    ["neon_citizen", 4, 3, 0, 1.4],
    ["pteranodon", 0, 10, -2, 1.1],
  ]) {
    const m = createMobModel({ type, hp: 100 });
    m.position.set(
      x,
      type === "pteranodon"
        ? y
        : Math.max(
            0,
            Math.floor(2 + Math.sin(x * 0.24) * 1.8 + Math.cos(z * 0.27)),
          ) - 0.5,
      z,
    );
    m.rotation.y = 3.5;
    m.scale.setScalar(scale);
    m.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    scene.add(m);
  }
  renderer.render(scene, cam);
  window.heroCanvas = renderer.domElement;
});
if (process.argv.includes("--hero"))
  await page.screenshot({ path: root + "/launcher/hero.png" });
await page.screenshot({ path: out + "/launcher-original-hero.png" });
const catalog = await page.evaluate(async () => {
  const { ITEMS, CREATIVE_ITEMS } = await import("/src/data.js"),
    { makeAtlas, itemIconCanvas } = await import("/src/textures.js");
  makeAtlas("renewed");
  const problems = [],
    ids = Object.keys(ITEMS);
  for (const id of ids) {
    const c = itemIconCanvas(id);
    if (!c) {
      problems.push({ id, error: "missing" });
      continue;
    }
    const data = c.getContext("2d").getImageData(0, 0, 32, 32).data,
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
  const selected = [
    "amber_shard",
    "ancient_fossil",
    "raw_chrome",
    "chrome_ingot",
    "chrome_scrap",
    "circuit_board",
    "power_cell",
    "chrome_arrow",
    "chrome_sword",
    "chrome_bow",
    "time_stone",
    "powered_time_machine",
    "apple",
    "bread",
    "ender_pearl",
    "diamond",
    "wooden_pickaxe",
    "triceratops_spawn_egg",
    "chrome_sentinel_spawn_egg",
    "cycad_log",
  ];
  document.body.replaceChildren();
  Object.assign(document.body.style, {
    background: "#292d25",
    color: "#e4eed7",
    font: "18px monospace",
    padding: "36px",
  });
  const title = document.createElement("h1");
  title.textContent = "DCSMCRAFT · SHARED PIXEL ITEM STYLE";
  document.body.append(title);
  const grid = document.createElement("div");
  Object.assign(grid.style, {
    display: "grid",
    gridTemplateColumns: "repeat(5,1fr)",
    gap: "20px",
  });
  document.body.append(grid);
  for (const id of selected) {
    const div = document.createElement("div");
    Object.assign(div.style, {
      background: "#3c4532",
      padding: "16px",
      textAlign: "center",
    });
    const img = document.createElement("img");
    img.src = itemIconCanvas(id).toDataURL();
    Object.assign(img.style, {
      width: "96px",
      height: "96px",
      imageRendering: "pixelated",
    });
    const label = document.createElement("div");
    label.textContent = ITEMS[id].name;
    label.style.fontSize = "14px";
    div.append(img, label);
    grid.append(div);
  }
  return { items: ids.length, creativeItems: CREATIVE_ITEMS.length, problems };
});
await page.screenshot({ path: out + "/pixel-item-contact-sheet.png" });
writeFileSync(
  out + "/pixel-item-audit.json",
  JSON.stringify({ ...catalog, errors }, null, 2),
);
const creatures = await page.evaluate(async () => {
  const T = await import("/node_modules/three/build/three.module.js"),
    { ERA_MOBS } = await import("/src/era-data.js"),
    { createMobModel } = await import("/src/models.js"),
    { animateEraModel } = await import("/src/era-models.js");
  document.body.replaceChildren();
  Object.assign(document.body.style, {
    padding: "24px",
    margin: "0",
    background: "#292d25",
    color: "#e4eed7",
    font: "18px monospace",
  });
  const h = document.createElement("h1");
  h.textContent = "DCSMCRAFT · PREHISTORIC & FUTURE CREATURES";
  document.body.append(h);
  const grid = document.createElement("div");
  Object.assign(grid.style, {
    display: "grid",
    gridTemplateColumns: "repeat(5,1fr)",
    gap: "14px",
  });
  document.body.append(grid);
  const renderer = new T.WebGLRenderer({
    antialias: false,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(296, 244);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.setClearColor("#3c4538");
  const report = [];
  for (const [type, info] of Object.entries(ERA_MOBS)) {
    const scene = new T.Scene(),
      model = createMobModel({ type, hp: info.hp });
    animateEraModel(
      model,
      { type, x: 0, y: 0, z: 0, vx: 1, vz: 0.5, vy: 0 },
      1.4,
      0.016,
      true,
    );
    model.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(model),
      center = bounds.getCenter(new T.Vector3()),
      size = bounds.getSize(new T.Vector3()),
      extent = Math.max(size.x, size.y, size.z, 1) * 0.7,
      cam = new T.OrthographicCamera(
        (-extent * 296) / 244,
        (extent * 296) / 244,
        extent,
        -extent,
        0.01,
        200,
      );
    cam.position
      .copy(center)
      .add(new T.Vector3(-4, 2.1, -6).multiplyScalar(extent));
    cam.lookAt(center);
    scene.add(model, new T.HemisphereLight("#eef5ff", "#61513c", 2.5));
    const light = new T.DirectionalLight("#fff0cf", 2.5);
    light.position.set(-5, 8, -5);
    scene.add(light);
    if (
      ![...bounds.min.toArray(), ...bounds.max.toArray()].every(Number.isFinite)
    )
      throw Error("Invalid staged creature bounds: " + type);
    renderer.render(scene, cam);
    const div = document.createElement("div"),
      img = document.createElement("img"),
      label = document.createElement("div");
    img.src = renderer.domElement.toDataURL();
    img.style.width = "100%";
    img.style.imageRendering = "pixelated";
    label.textContent = info.name || type;
    label.style.padding = "8px";
    div.style.background = "#3c4538";
    div.append(img, label);
    grid.append(div);
    let meshCount = 0;
    model.traverse((o) => {
      if (o.isMesh) meshCount++;
    });
    report.push({
      type,
      meshCount,
      pixelStyle: model.userData.pixelStyle,
      bounds: { min: bounds.min.toArray(), max: bounds.max.toArray() },
    });
  }
  renderer.dispose();
  return report;
});
await page.setViewportSize({ width: 1600, height: 1050 });
await page.screenshot({
  path: out + "/pixel-creature-contact-sheet.png",
  fullPage: true,
});
writeFileSync(
  out + "/pixel-creatures.json",
  JSON.stringify(creatures, null, 2),
);
await browser.close();
console.log(JSON.stringify({ catalog, errors }));
if (catalog.problems.length || errors.length) process.exitCode = 1;
