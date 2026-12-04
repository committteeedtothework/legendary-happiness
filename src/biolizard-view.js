import * as T from "three";
import { ShadowAvatar } from "./shadow-model.js";
import { BiolizardActor } from "./biolizard-model.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { FXAAShader } from "three/addons/shaders/FXAAShader.js";
import { ChamberOcclusion } from "./biolizard-occlusion.js";
import {
  BiolizardAtmosphere,
  chamberStone,
  chamberSediment,
} from "./biolizard-atmosphere.js";
import {
  biolizardTargets,
  weakPoint,
  railStart,
  biolizardRailPoint,
} from "./biolizard-simulation.js";
const TAU = Math.PI * 2;
function mesh(parent, geometry, material, x = 0, y = 0, z = 0, scale) {
  const m = new T.Mesh(geometry, material);
  m.position.set(x, y, z);
  if (scale) m.scale.set(...scale);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
const standard = (color, roughness = 0.75, metalness = 0.05) =>
  new T.MeshStandardMaterial({ color, roughness, metalness });
function stoneTexture(scales = false) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d");
  ctx.fillStyle = scales ? "#a44e2b" : "#676060";
  ctx.fillRect(0, 0, 256, 256);
  let state = 421;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  if (scales)
    for (let y = -12; y < 270; y += 13)
      for (let x = -12; x < 270; x += 17) {
        const a = x + (y % 26 ? 8 : 0);
        ctx.fillStyle = `hsl(${17 + random() * 7} 54% ${28 + random() * 19}%)`;
        ctx.beginPath();
        ctx.ellipse(a, y, 8, 6, random() * 0.3, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = "#6f351e";
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
  else
    for (let y = 0; y < 256; y += 32)
      for (let x = 0; x < 256; x += 64) {
        const px = (x + (y % 64 ? 32 : 0)) % 256;
        ctx.fillStyle = `hsl(210 4% ${28 + random() * 15}%)`;
        ctx.fillRect(px + 1, y + 1, 61, 29);
        ctx.strokeStyle = "#969082";
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 3, y + 3, 56, 24);
      }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(scales ? 3 : 5, scales ? 2 : 5);
  return t;
}
function tube(parent, points, radius, material, segments = 40) {
  return mesh(
    parent,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
      segments,
      radius,
      8,
      false,
    ),
    material,
  );
}
export function timeSpaceRift() {
  const root = new T.Group();
  root.name = "Rift in Time and Space Anomaly";
  const edge = [];
  for (let i = 0; i <= 15; i++) {
    const y = (i / 15) * 5.4,
      w = Math.sin((i / 15) * Math.PI) * (0.65 + (i % 3) * 0.17);
    edge.push(new T.Vector3(-w, y, Math.sin(i * 2.7) * 0.08));
  }
  const shape = new T.Shape();
  shape.moveTo(edge[0].x, edge[0].y);
  for (const p of edge.slice(1)) shape.lineTo(p.x, p.y);
  for (const p of [...edge].reverse()) shape.lineTo(-p.x, p.y);
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 } },
    vertexShader:
      "varying vec2 v; void main(){v=vec2(position.x*.45+.5,position.y/5.4);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader:
      "varying vec2 v;uniform float time;void main(){float n=abs(sin(v.y*53.+sin(v.x*32.+time*2.)*4.-time*3.));float x=abs(v.x-.5);vec3 c=mix(vec3(.004,.008,.022),vec3(.04,.3,.45),smoothstep(.17,.48,x));c+=vec3(.25,.03,.3)*pow(max(0.,1.-n*12.),4.);gl_FragColor=vec4(c,.95);}",
  });
  const face = mesh(root, new T.ShapeGeometry(shape, 24), mat);
  face.castShadow = false;
  for (const sign of [-1, 1])
    tube(
      root,
      edge.map((p) => [p.x * sign, p.y, 0.03]),
      0.035,
      new T.MeshBasicMaterial({ color: sign < 0 ? 0x91faff : 0xf6a5ff }),
    );
  for (let i = 0; i < 9; i++) {
    const y = 0.5 + i * 0.53,
      side = i % 2 ? 1 : -1;
    tube(
      root,
      [
        [side * 0.5, y, 0],
        [side * (1.1 + (i % 3) * 0.13), y + 0.3, 0],
        [side * 1.55, y + 0.13, 0.03],
      ],
      0.014,
      new T.MeshBasicMaterial({ color: 0x73dfff }),
      5,
    );
  }
  const light = new T.PointLight(0x46caff, 12, 9, 2);
  light.position.y = 2.6;
  root.add(light);
  root.userData.material = mat;
  return root;
}
export function animateTimeSpaceRift(root, time) {
  root.userData.material.uniforms.time.value = time;
  root.scale.x = 1 + Math.sin(time * 2.8) * 0.055;
}
export class BiolizardView {
  constructor(game, asset, bossAsset) {
    this.game = game;
    this.scene = new T.Scene();
    this.scene.background = new T.Color(0x08151c);
    this.scene.fog = new T.Fog(0x08151c, 65, 125);
    this.camera = new T.PerspectiveCamera(58, 1, 0.1, 180);
    this.camera.position.set(0, 11, 40);
    this.scene.add(new T.HemisphereLight(0x8caac2, 0x31313a, 0.86));
    const rim = new T.DirectionalLight(0x7fb2d9, 1.35);
    rim.position.set(18, 17, -28);
    this.scene.add(rim);
    const key = new T.DirectionalLight(0xffe4c7, 2.65);
    key.position.set(-15, 35, 18);
    key.castShadow = true;
    const shadowSize = (game.settings.graphics || 3) >= 3 ? 2048 : 1024;
    key.shadow.mapSize.set(shadowSize, shadowSize);
    Object.assign(key.shadow.camera, {
      left: -40,
      right: 40,
      top: 40,
      bottom: -40,
      near: 1,
      far: 100,
    });
    key.shadow.bias = -0.00035;
    key.shadow.normalBias = 0.04;
    this.scene.add(key);
    const blue = new T.PointLight(0x52c2e4, 420, 70, 2);
    blue.position.set(0, 23, 0);
    this.scene.add(blue);
    this.floorMaterial = standard(0xa4a19a);
    const stone = chamberStone();
    this.floorMaterial.map = stone.color;
    this.floorMaterial.map.anisotropy = Math.min(
      (game.settings.graphics || 3) >= 3 ? 8 : 1,
      game.renderer.gl.capabilities.getMaxAnisotropy(),
    );
    this.floorMaterial.bumpMap =
      (game.settings.graphics || 3) >= 2 ? stone.relief : null;
    this.floorMaterial.bumpScale = 0.14;
    this.floorMaterial.aoMap = stone.relief;
    this.floorMaterial.aoMapIntensity = 0.55;
    // Real, visible gaps across the walkway match the simulated water channels.
    for (const start of [0.036, Math.PI + 0.036]) {
      const floor = mesh(
        this.scene,
        new T.RingGeometry(21.3, 34.5, 96, 3, start, Math.PI - 0.072),
        this.floorMaterial,
      );
      floor.rotation.x = -Math.PI / 2;
    }
    const sediment = chamberSediment();
    sediment.anisotropy = Math.min(
      (game.settings.graphics || 3) >= 3 ? 8 : 1,
      game.renderer.gl.capabilities.getMaxAnisotropy(),
    );
    const basin = mesh(
      this.scene,
      new T.CircleGeometry(21.3, 80),
      new T.MeshStandardMaterial({
        map: sediment,
        color: 0xaaa395,
        roughness: 0.97,
        metalness: 0,
      }),
      0,
      -0.35,
      0,
    );
    basin.rotation.x = -Math.PI / 2;
    const water = new T.MeshStandardMaterial({
      color: 0x3f7971,
      emissive: 0x112d2c,
      transparent: true,
      opacity: 0.85,
      roughness: 0.15,
      metalness: 0.35,
    });
    for (const sign of [-1, 1])
      mesh(
        this.scene,
        new T.BoxGeometry(14, 0.1, 1.8),
        water,
        sign * 28,
        -0.16,
        0,
      );
    for (const radius of [21.3, 34.2]) {
      const rim = mesh(
        this.scene,
        new T.TorusGeometry(radius, 0.23, 6, 160),
        standard(0x79735c, 0.6, 0.3),
        0,
        0.04,
        0,
      );
      rim.rotation.x = -Math.PI / 2;
    }
    const wallMat = standard(0x172f3d, 0.63, 0.5),
      hex = new T.CylinderGeometry(4.3, 4.3, 0.6, 6);
    wallMat.emissive.set(0x12324a);
    wallMat.emissiveIntensity = 0.22;
    hex.rotateX(Math.PI / 2);
    const walls = new T.InstancedMesh(hex, wallMat, 160),
      dummy = new T.Object3D();
    let ix = 0;
    for (let row = 0; row < 4; row++)
      for (let i = 0; i < 40; i++) {
        const a = ((i + (row % 2) * 0.5) / 40) * TAU;
        dummy.position.set(
          Math.sin(a) * 48,
          7.5 + row * 6.45,
          Math.cos(a) * 48,
        );
        dummy.rotation.set(0, a, 0);
        dummy.updateMatrix();
        walls.setMatrixAt(ix++, dummy.matrix);
      }
    walls.receiveShadow = true;
    this.scene.add(walls);
    mesh(
      this.scene,
      new T.CylinderGeometry(48.7, 48.7, 32, 100, 1, true),
      new T.MeshStandardMaterial({
        color: 0x080f1c,
        roughness: 0.9,
        side: T.DoubleSide,
      }),
      0,
      16,
      0,
    );
    const base = mesh(
      this.scene,
      new T.CylinderGeometry(48.5, 48.5, 5, 80, 1, true),
      this.floorMaterial,
      0,
      2.1,
      0,
    );
    base.material = new T.MeshStandardMaterial({
      map: this.floorMaterial.map,
      color: 0x777065,
      side: T.DoubleSide,
    });
    const outer = mesh(
      this.scene,
      new T.RingGeometry(34.5, 48.5, 100),
      standard(0x282d32, 0.8, 0.25),
      0,
      -0.18,
      0,
    );
    outer.rotation.x = -Math.PI / 2;
    const steel = standard(0x827e91, 0.33, 0.65),
      purple = standard(0x76678c, 0.38, 0.65),
      green = standard(0x425a52, 0.48, 0.55);
    mesh(
      this.scene,
      new T.CylinderGeometry(8, 10, 2.7, 12),
      purple,
      0,
      25.5,
      0,
    );
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU,
        x = Math.sin(a),
        z = Math.cos(a);
      tube(
        this.scene,
        [
          [x * 8, 26, z * 8],
          [x * 27, 23, z * 27],
          [x * 39, 13, z * 39],
          [x * 43, 1, z * 43],
        ],
        0.35,
        steel,
      );
      mesh(
        this.scene,
        new T.CylinderGeometry(1.6, 1.1, 5.6, 16),
        steel,
        x * 5.5,
        22.5,
        z * 5.5,
      );
      mesh(
        this.scene,
        new T.SphereGeometry(1.3, 20, 12),
        purple,
        x * 5.5,
        19.5,
        z * 5.5,
        [1, 0.8, 1],
      );
      tube(
        this.scene,
        [
          [x * 5, 20, z * 5],
          [x * 3.3, 16, z * 3.3],
          [x * 2, 10, z * 2],
        ],
        0.17,
        green,
      );
    }
    const beam = mesh(
      this.scene,
      new T.CylinderGeometry(2.2, 1.4, 13, 40, 1, true),
      new T.MeshBasicMaterial({
        color: 0x70e2a2,
        transparent: true,
        opacity: 0.08,
        side: T.DoubleSide,
        depthWrite: false,
      }),
      0,
      17,
      -1,
    );
    // Artificial Emerald shrine, isolated from the fighting lane.
    mesh(
      this.scene,
      new T.CylinderGeometry(6, 8, 2.5, 8),
      this.floorMaterial,
      0,
      1.2,
      -36,
    );
    mesh(
      this.scene,
      new T.OctahedronGeometry(3),
      new T.MeshStandardMaterial({
        color: 0x68ffc0,
        emissive: 0x28a97d,
        emissiveIntensity: 0.7,
        roughness: 0.12,
        metalness: 0.2,
      }),
      0,
      4.4,
      -36,
    );
    this.boss = new BiolizardActor(
      bossAsset,
      game.renderer.gl,
      game.settings.graphics || 3,
    );
    this.rail = tube(
      this.boss.root,
      Array.from({ length: 41 }, (_, i) => {
        const p = biolizardRailPoint({ bossYaw: 0 }, i / 40);
        return [p.x, p.y, p.z];
      }),
      0.1,
      new T.MeshBasicMaterial({ color: 0xffed95 }),
    );
    this.coreLight = new T.PointLight(0xff324d, 22, 22, 2);
    this.coreLight.position.set(0, 8.6, -1);
    this.boss.root.add(this.coreLight);
    this.scene.add(this.boss.root);
    this.avatar = new ShadowAvatar(
      asset,
      game.renderer.gl,
      game.settings.graphics || 3,
    );
    this.scene.add(this.avatar.root, this.avatar.ground);
    this.rings = [];
    const rg = new T.TorusGeometry(0.48, 0.13, 8, 18),
      rm = standard(0xffd25a, 0.25, 0.7);
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16;
      this.rings.push(
        mesh(this.scene, rg, rm, Math.sin(a) * 31, 0.8, Math.cos(a) * 31),
      );
    }
    this.eggs = [];
    for (let i = 0; i < 18; i++)
      this.eggs.push(
        mesh(
          this.scene,
          new T.SphereGeometry(0.85, 20, 14),
          new T.MeshStandardMaterial({
            color: 0xffb1d3,
            emissive: 0xf02e8e,
            emissiveIntensity: 0.6,
            roughness: 0.2,
          }),
        ),
      );
    this.shots = [];
    for (let i = 0; i < 18; i++)
      this.shots.push(
        mesh(
          this.scene,
          new T.SphereGeometry(0.8, 18, 12),
          new T.MeshStandardMaterial({
            color: 0x211a40,
            emissive: 0x913fff,
            emissiveIntensity: 1.2,
            roughness: 0.3,
          }),
        ),
      );
    this.scatter = [];
    for (let i = 0; i < 20; i++) this.scatter.push(mesh(this.scene, rg, rm));
    this.returnRift = timeSpaceRift();
    this.returnRift.position.set(0, 0, 30);
    this.scene.add(this.returnRift);
    this.atmosphere = new BiolizardAtmosphere(
      this.scene,
      game.settings.graphics || 3,
    );
    this.targetPoint = null;
    this.cameraPosition = new T.Vector3();
    this.look = new T.Vector3();
    this.lastCamera = false;
    this.composer = new EffectComposer(game.renderer.gl);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.ao = new ChamberOcclusion(this.scene, this.camera, 256, 256, 16);
    this.ao.kernelRadius = 2.6;
    this.ao.minDistance = 0.001;
    this.ao.maxDistance = 0.065;
    this.composer.addPass(this.ao);
    this.fxaa = new ShaderPass(FXAAShader);
    this.composer.addPass(this.fxaa);
    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }
  frame(s, dt) {
    this.boss.frame(s, dt);
    this.atmosphere.frame(s, dt);
    this.rail.visible = s.stage === "exposed";
    this.coreLight.intensity =
      s.stage === "victory"
        ? 7 * Math.max(0, 1 - s.age / 4.8)
        : ["exposed", "eggs", "gravity"].includes(s.stage)
          ? 28 + Math.sin(s.time * 7) * 5
          : 9;
    this.avatar.frame(s, dt);
    this.rings.forEach((m, i) => {
      m.visible = !s.collected.includes(i);
      m.rotation.y = s.time * 2;
      m.position.y = 0.8 + Math.sin(s.time * 3 + i) * 0.1;
    });
    this.eggs.forEach((m, i) => {
      const e = s.eggs[i];
      m.visible = !!e && !e.used;
      if (e) {
        m.position.set(e.x, e.y, e.z);
        m.scale.setScalar(1 + Math.sin(s.time * 5 + i) * 0.08);
      }
    });
    this.shots.forEach((m, i) => {
      const q = s.projectiles[i];
      m.visible = !!q;
      if (q) m.position.set(q.x, q.y, q.z);
    });
    this.scatter.forEach((m, i) => {
      const r = s.scattered[i];
      m.visible = !!r;
      if (r) {
        m.position.set(
          Math.sin(r.angle) * r.radius,
          0.5 + Math.abs(Math.sin(r.age * 6)) * Math.max(0, 2 - r.age),
          Math.cos(r.angle) * r.radius,
        );
        m.rotation.y = s.time * 5;
      }
    });
    this.returnRift.visible = s.returnReady && s.age > 7.2;
    animateTimeSpaceRift(this.returnRift, s.age);
    const p = s.player,
      cinema = s.stage === "intro",
      focus = s.rail || s.homing || p.radius < 19;
    const downed = s.stage === "victory";
    const angle = downed
      ? s.bossYaw + 0.55 + Math.min(s.age, 6.5) * 0.07
      : cinema
        ? s.time * 0.18 + 0.45
        : p.angle;
    const distance = Math.min(
      46,
      downed ? 39 : focus ? Math.max(25, p.radius + 12) : p.radius + 13,
    );
    this.cameraPosition.set(
      Math.sin(angle) * distance,
      downed ? 10.5 : cinema ? 14 : focus ? Math.max(13, p.y + 7) : 8.5,
      Math.cos(angle) * distance,
    );
    this.look.set(
      downed ? 0 : focus ? p.x * 0.45 : p.x * 0.25,
      downed ? 3.7 : focus ? p.y * 0.5 + 4.2 : 3.6,
      downed ? 1 : focus ? p.z * 0.45 : p.z * 0.25,
    );
    if (!this.lastCamera) this.camera.position.copy(this.cameraPosition);
    this.camera.position.lerp(this.cameraPosition, 1 - Math.exp(-dt * 5.5));
    if (downed && s.age > 2.5 && s.age < 2.9) {
      const amount = (1 - (s.age - 2.5) / 0.4) * 0.1;
      this.camera.position.y += Math.sin(s.age * 77) * amount;
    }
    this.camera.lookAt(this.look);
    this.lastCamera = true;
    const gl = this.game.renderer.gl,
      canvas = gl.domElement;
    this.camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    this.camera.updateProjectionMatrix();
    const target = biolizardTargets(s)[0];
    this.targetPoint = null;
    if (target) {
      const v = new T.Vector3(target.x, target.y, target.z).project(
        this.camera,
      );
      if (v.z < 1 && v.z > -1)
        this.targetPoint = {
          x: (v.x + 1) * 50,
          y: (1 - v.y) * 50,
          kind: target.kind,
        };
    }
    const oldShadow = gl.shadowMap.enabled,
      oldShadowType = gl.shadowMap.type;
    gl.shadowMap.enabled = (this.game.settings.graphics || 3) >= 2;
    gl.shadowMap.type = T.PCFSoftShadowMap;
    const old = gl.toneMapping,
      exposure = gl.toneMappingExposure;
    gl.toneMapping = T.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.12;
    try {
      if ((this.game.settings.graphics || 3) >= 3) {
        const ratio = gl.getPixelRatio(),
          w = canvas.clientWidth,
          h = canvas.clientHeight;
        if (this.outputSize !== `${w}:${h}:${ratio}`) {
          this.composer.setPixelRatio(ratio);
          this.composer.setSize(w, h);
          this.ao.setSize(
            Math.ceil(w * ratio * 0.6),
            Math.ceil(h * ratio * 0.6),
          );
          this.fxaa.material.uniforms.resolution.value.set(
            1 / (w * ratio),
            1 / (h * ratio),
          );
          this.outputSize = `${w}:${h}:${ratio}`;
        }
        this.composer.render(dt);
      } else gl.render(this.scene, this.camera);
    } finally {
      gl.shadowMap.enabled = oldShadow;
      gl.shadowMap.type = oldShadowType;
      gl.toneMapping = old;
      gl.toneMappingExposure = exposure;
    }
  }
  dispose() {
    this.composer.dispose();
    this.ao.dispose();
    this.fxaa.dispose();
    this.outputPass.dispose();
    const geometries = new Set(),
      materials = new Set(),
      textures = new Set();
    this.scene.traverse((o) => {
      o.shadow?.dispose();
      if (o.userData.sharedShadow || o.userData.sharedBiolizard) {
        o.skeleton?.dispose();
        if (o.userData.actorMaterialOwned)
          for (const m of Array.isArray(o.material) ? o.material : [o.material])
            m.dispose();
        return;
      }
      if (o.geometry) geometries.add(o.geometry);
      for (const m of Array.isArray(o.material) ? o.material : [o.material])
        if (m) materials.add(m);
    });
    for (const m of materials) {
      for (const value of Object.values(m))
        if (value?.isTexture) textures.add(value);
      m.dispose();
    }
    for (const g of geometries) g.dispose();
    for (const t of textures) t.dispose();
    this.scene.clear();
  }
}
