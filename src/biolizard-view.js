import * as T from "three";
import { ShadowAvatar } from "./shadow-model.js";
import {
  biolizardTargets,
  weakPoint,
  railStart,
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
        ctx.fillStyle = `hsl(24 7% ${28 + random() * 15}%)`;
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
function buildBiolizard() {
  const root = new T.Group();
  root.name = "Biolizard — original SA2 reference recreation";
  const skin = standard(0xffefe0, 0.9);
  skin.map = stoneTexture(true);
  const belly = standard(0x3c4447),
    armor = standard(0x566669, 0.45, 0.58),
    dark = standard(0x202c32, 0.52, 0.5),
    cable = standard(0x2f5b4f, 0.55, 0.25);
  const sphere = new T.SphereGeometry(1, 40, 24);
  mesh(root, sphere, skin, 0, 5.4, -0.5, [8.4, 5.2, 12]);
  mesh(root, sphere, belly, 0, 3.1, 2, [7.5, 3.4, 10.5]);
  const neck = mesh(root, sphere, skin, 0, 3.2, 11, [5.4, 3.3, 7.5]);
  neck.rotation.x = -0.1;
  const head = new T.Group();
  head.position.set(0, 2.6, 17.3);
  root.add(head);
  mesh(head, sphere, skin, 0, 0.3, 0, [4.8, 2.7, 5.6]);
  mesh(head, sphere, belly, 0, -0.8, 1.2, [4.6, 1.6, 4.8]);
  const mouth = mesh(
    head,
    sphere,
    standard(0x140d0d),
    0,
    -0.2,
    2.6,
    [4.5, 0.38, 3.2],
  );
  const jaw = mesh(head, sphere, skin, 0, -1.25, 1.1, [4.5, 0.6, 4.8]);
  for (const side of [-1, 1]) {
    const eye = mesh(
      head,
      sphere,
      standard(0xb3a948, 0.35),
      side * 3.9,
      1.4,
      1.5,
      [0.7, 0.65, 0.65],
    );
    mesh(
      head,
      sphere,
      standard(0x171714),
      side * 4.03,
      1.45,
      1.94,
      [0.16, 0.5, 0.18],
    );
    mesh(
      head,
      new T.BoxGeometry(2.1, 0.5, 1.3),
      skin,
      side * 3.5,
      1.95,
      1.6,
    ).rotation.z = side * 0.19;
    for (let i = 0; i < 8; i++) {
      const tooth = mesh(
        head,
        new T.ConeGeometry(0.25, 0.65, 5),
        standard(0xd5c39b),
        side * (1 + i * 0.4),
        -0.27,
        5 - i * 0.24,
      );
      tooth.rotation.x = Math.PI;
    }
    tube(
      root,
      [
        [side * 4, 2.6, 19],
        [side * 5.5, 3.5, 11],
        [side * 5.7, 8, 4],
        [side * 3.7, 10.1, -1],
      ],
      0.23,
      cable,
    );
    for (const z of [-6, 7]) {
      const leg = new T.Group();
      leg.position.set(side * 7, 4, z);
      root.add(leg);
      const upper = mesh(
        leg,
        sphere,
        skin,
        side * 0.9,
        -0.9,
        0.7,
        [2.7, 3.5, 2.3],
      );
      upper.rotation.z = side * 0.6;
      const lower = mesh(leg, sphere, skin, side * 3, -2.2, 2, [2.6, 1.8, 3.3]);
      mesh(
        leg,
        new T.CylinderGeometry(2.1, 2.1, 1.1, 16),
        armor,
        side * 2.8,
        -2.4,
        2.6,
      ).rotation.x = Math.PI / 2;
      for (let i = 0; i < 3; i++)
        mesh(
          leg,
          new T.ConeGeometry(0.52, 2.1, 8),
          standard(0x393b34),
          side * (2 + i * 0.75),
          -2.5,
          5.2,
        ).rotation.x = Math.PI / 2;
    }
  }
  const tail = new T.Group();
  root.add(tail);
  // Tapered curving tail, with a low silhouette distinct from the head.
  for (let i = 0; i < 18; i++) {
    const t = i / 17,
      z = -10 - t * 19,
      x = Math.sin(t * 1.4) * -7,
      r = 3.7 * (1 - t) + 0.18;
    mesh(tail, sphere, skin, x, 2.7 - t * 1.6, z, [r, r * 0.9, 2]);
    if (i % 4 === 0 && i < 14)
      mesh(
        tail,
        new T.CylinderGeometry(r * 1.04, r * 1.04, 0.8, 16),
        armor,
        x,
        2.7 - t * 1.6,
        z,
      ).rotation.x = Math.PI / 2;
  }
  for (const side of [-1, 1]) {
    mesh(
      root,
      new T.BoxGeometry(2.1, 2.6, 8.5),
      armor,
      side * 6,
      8,
      0,
    ).rotation.z = -side * 0.45;
    for (const z of [-2, 2])
      mesh(root, new T.BoxGeometry(1.7, 0.8, 1.6), dark, side * 6.5, 8.4, z);
  }
  mesh(root, new T.CylinderGeometry(4.3, 5.4, 1.4, 16), dark, 0, 9, -1);
  mesh(
    root,
    new T.TorusGeometry(3.6, 0.45, 10, 48),
    armor,
    0,
    10,
    -1,
  ).rotation.x = Math.PI / 2;
  const coreMaterial = new T.MeshStandardMaterial({
    color: 0xfc2439,
    emissive: 0xff1529,
    emissiveIntensity: 1.4,
    roughness: 0.3,
  });
  const core = mesh(
    root,
    new T.SphereGeometry(2.8, 32, 16),
    coreMaterial,
    0,
    9.7,
    -1,
    [1, 0.37, 1],
  );
  const pulse = new T.PointLight(0xff203d, 20, 22, 2);
  pulse.position.set(0, 10.3, -1);
  root.add(pulse);
  const railPoints = [
    [0, 2, 22],
    [4.8, 3.6, 17],
    [5.3, 5.7, 11],
    [4.6, 8, 4],
    [0, 10, -1],
  ];
  tube(root, railPoints, 0.24, cable);
  const rail = tube(
    root,
    railPoints.map((p) => [p[0], p[1] + 0.19, p[2]]),
    0.075,
    new T.MeshBasicMaterial({ color: 0xfff3b0 }),
  );
  return { root, head, jaw, mouth, tail, core, pulse, rail, coreMaterial };
}
export class BiolizardView {
  constructor(game, asset) {
    this.game = game;
    this.scene = new T.Scene();
    this.scene.background = new T.Color(0x08151c);
    this.scene.fog = new T.Fog(0x08151c, 65, 125);
    this.camera = new T.PerspectiveCamera(58, 1, 0.1, 180);
    this.camera.position.set(0, 11, 40);
    this.scene.add(new T.HemisphereLight(0x9bbac9, 0x50362a, 2.1));
    const key = new T.DirectionalLight(0xffc59b, 3.4);
    key.position.set(-15, 35, 18);
    this.scene.add(key);
    const blue = new T.PointLight(0x52c2e4, 75, 85, 2);
    blue.position.set(0, 23, 0);
    this.scene.add(blue);
    this.floorMaterial = standard(0xa4a19a);
    this.floorMaterial.map = stoneTexture();
    // Real, visible gaps across the walkway match the simulated water channels.
    for (const start of [0.036, Math.PI + 0.036]) {
      const floor = mesh(
        this.scene,
        new T.RingGeometry(21.3, 34.5, 96, 3, start, Math.PI - 0.072),
        this.floorMaterial,
      );
      floor.rotation.x = -Math.PI / 2;
    }
    const basin = mesh(
      this.scene,
      new T.CircleGeometry(21.3, 80),
      standard(0x484140),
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
      hex = new T.CylinderGeometry(3.05, 3.05, 0.6, 6);
    hex.rotateX(Math.PI / 2);
    const walls = new T.InstancedMesh(hex, wallMat, 168),
      dummy = new T.Object3D();
    let ix = 0;
    for (let row = 0; row < 6; row++)
      for (let i = 0; i < 28; i++) {
        const a = ((i + (row % 2) * 0.5) / 28) * TAU;
        dummy.position.set(Math.sin(a) * 48, 7 + row * 4.6, Math.cos(a) * 48);
        dummy.rotation.set(0, a, Math.PI / 2);
        dummy.updateMatrix();
        walls.setMatrixAt(ix++, dummy.matrix);
      }
    this.scene.add(walls);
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
    this.boss = buildBiolizard();
    this.scene.add(this.boss.root);
    this.avatar = new ShadowAvatar(asset);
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
    this.targetPoint = null;
    this.cameraPosition = new T.Vector3();
    this.look = new T.Vector3();
    this.lastCamera = false;
  }
  frame(s, dt) {
    this.boss.root.rotation.y = s.bossYaw;
    this.boss.root.scale.y =
      s.stage === "victory"
        ? Math.max(0.6, 1 - s.age * 0.15)
        : 1 + Math.sin(s.time * 2) * 0.012;
    this.boss.head.rotation.x =
      s.stage === "barrage"
        ? -0.1 + Math.sin(s.time * 9) * 0.04
        : s.stage === "exposed"
          ? 0.08
          : Math.sin(s.time) * 0.015;
    this.boss.jaw.position.y = -1.25 - (s.stage === "barrage" ? 0.5 : 0);
    this.boss.tail.rotation.y = Math.sin(s.time * 2) * 0.1;
    this.boss.coreMaterial.emissiveIntensity = [
      "exposed",
      "eggs",
      "gravity",
    ].includes(s.stage)
      ? 1.7 + Math.sin(s.time * 8) * 0.5
      : 0.35;
    this.boss.rail.visible = s.stage === "exposed";
    this.boss.pulse.intensity = this.boss.coreMaterial.emissiveIntensity * 11;
    this.avatar.frame(s);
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
    this.returnRift.visible = s.returnReady;
    animateTimeSpaceRift(this.returnRift, s.age);
    const p = s.player,
      cinema = s.stage === "intro",
      focus = s.rail || s.homing || p.radius < 19;
    const angle = cinema ? s.time * 0.18 + 0.45 : p.angle;
    const distance = Math.min(
      46,
      focus ? Math.max(25, p.radius + 12) : p.radius + 13,
    );
    this.cameraPosition.set(
      Math.sin(angle) * distance,
      cinema ? 14 : focus ? Math.max(13, p.y + 7) : 8.5,
      Math.cos(angle) * distance,
    );
    this.look.set(
      focus ? p.x * 0.45 : p.x * 0.25,
      focus ? p.y * 0.5 + 4.2 : 3.6,
      focus ? p.z * 0.45 : p.z * 0.25,
    );
    if (!this.lastCamera) this.camera.position.copy(this.cameraPosition);
    this.camera.position.lerp(this.cameraPosition, 1 - Math.exp(-dt * 5.5));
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
    const old = gl.toneMapping,
      exposure = gl.toneMappingExposure;
    gl.toneMapping = T.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.25;
    try {
      gl.render(this.scene, this.camera);
    } finally {
      gl.toneMapping = old;
      gl.toneMappingExposure = exposure;
    }
  }
  dispose() {
    const geometries = new Set(),
      materials = new Set(),
      textures = new Set();
    this.scene.traverse((o) => {
      if (o.userData.sharedShadow) {
        o.skeleton?.dispose();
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
