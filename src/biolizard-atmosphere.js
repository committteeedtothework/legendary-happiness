import * as T from "three";

function texture(draw, srgb = false) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  draw(canvas.getContext("2d"));
  const map = new T.CanvasTexture(canvas);
  if (srgb) map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(3, 3);
  return map;
}
export function chamberStone() {
  let seed = 58013;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const stones = [];
  for (let row = 0; row < 8; row++)
    for (let col = -1; col < 8; col++)
      stones.push({
        x: col * 72 + (row % 2) * 36,
        y: row * 64,
        v: 64 + random() * 28,
        n: random(),
      });
  const color = texture((c) => {
    c.fillStyle = "#272b2e";
    c.fillRect(0, 0, 512, 512);
    for (const p of stones) {
      const g = c.createLinearGradient(p.x, p.y, p.x + 70, p.y + 62);
      g.addColorStop(0, `rgb(${p.v + 14},${p.v + 17},${p.v + 19})`);
      g.addColorStop(1, `rgb(${p.v - 6},${p.v - 3},${p.v})`);
      c.fillStyle = g;
      c.fillRect(p.x + 2, p.y + 2, 68, 60);
      c.strokeStyle = "#8a8e8d";
      c.globalAlpha = 0.24;
      c.strokeRect(p.x + 3.5, p.y + 3.5, 65, 57);
      c.globalAlpha = 1;
    }
    const pixels = c.getImageData(0, 0, 512, 512);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const n = (random() - 0.5) * 13;
      for (let j = 0; j < 3; j++) pixels.data[i + j] += n;
    }
    c.putImageData(pixels, 0, 0);
  }, true);
  const relief = texture((c) => {
    c.fillStyle = "#242424";
    c.fillRect(0, 0, 512, 512);
    for (const p of stones) {
      c.fillStyle = `rgb(${150 + p.n * 20},${150 + p.n * 20},${150 + p.n * 20})`;
      c.fillRect(p.x + 2, p.y + 2, 68, 60);
      c.fillStyle = "#bcbcbc";
      c.fillRect(p.x + 4, p.y + 4, 64, 56);
    }
  });
  return { color, relief };
}

export function chamberSediment() {
  let seed = 7139;
  const color = texture((c) => {
    const pixels = c.createImageData(512, 512);
    for (let i = 0; i < pixels.data.length; i += 4) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const grain = ((seed >>> 16) / 65535 - 0.5) * 36;
      pixels.data[i] = 113 + grain;
      pixels.data[i + 1] = 107 + grain;
      pixels.data[i + 2] = 94 + grain;
      pixels.data[i + 3] = 255;
    }
    c.putImageData(pixels, 0, 0);
    for (let i = 0; i < 12; i++) {
      const x = (i * 173) % 512,
        y = (i * 297) % 512;
      const g = c.createRadialGradient(x, y, 3, x, y, 35 + (i % 4) * 8);
      g.addColorStop(0, "rgba(35,39,39,.16)");
      g.addColorStop(1, "rgba(35,39,39,0)");
      c.fillStyle = g;
      c.fillRect(x - 65, y - 65, 130, 130);
    }
  }, true);
  return color;
}

function contactMap() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const c = canvas.getContext("2d"),
    g = c.createRadialGradient(64, 64, 8, 64, 64, 63);
  g.addColorStop(0, "rgba(0,0,0,.7)");
  g.addColorStop(0.45, "rgba(0,0,0,.38)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(canvas);
}
function addMesh(parent, geometry, material, x, y, z) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export class BiolizardAtmosphere {
  constructor(scene, quality) {
    this.time = 0;
    this.root = new T.Group();
    this.root.name =
      "ARK chamber — machinery, contact occlusion and atmosphere";
    scene.add(this.root);
    const metal = new T.MeshStandardMaterial({
      color: 0x344854,
      roughness: 0.46,
      metalness: 0.62,
    });
    this.lampMaterial = new T.MeshStandardMaterial({
      color: 0xffd5a0,
      emissive: 0xffae62,
      emissiveIntensity: 0.7,
      roughness: 0.35,
    });
    const cold = new T.MeshStandardMaterial({
      color: 0x486b78,
      emissive: 0x2e7f9a,
      emissiveIntensity: 0.45,
      roughness: 0.48,
      metalness: 0.55,
    });
    const dummy = new T.Object3D(),
      ribs = new T.InstancedMesh(new T.BoxGeometry(1.3, 23, 1.5), metal, 16),
      lamps = new T.InstancedMesh(
        new T.BoxGeometry(2.6, 0.28, 0.7),
        this.lampMaterial,
        16,
      ),
      housings = new T.InstancedMesh(
        new T.BoxGeometry(3.3, 0.7, 1.1),
        metal,
        16,
      );
    ribs.castShadow = ribs.receiveShadow = true;
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      dummy.position.set(Math.sin(a) * 46.6, 13, Math.cos(a) * 46.6);
      dummy.rotation.set(0, a, 0);
      dummy.updateMatrix();
      ribs.setMatrixAt(i, dummy.matrix);
      dummy.position.set(Math.sin(a) * 39, 3.7, Math.cos(a) * 39);
      dummy.updateMatrix();
      housings.setMatrixAt(i, dummy.matrix);
      dummy.position.y = 3.82;
      dummy.position.x -= Math.sin(a) * 0.56;
      dummy.position.z -= Math.cos(a) * 0.56;
      dummy.updateMatrix();
      lamps.setMatrixAt(i, dummy.matrix);
      if (quality >= 2 && i % (quality >= 3 ? 4 : 8) === 0) {
        const light = new T.PointLight(
          0xffc488,
          quality >= 3 ? 120 : 90,
          26,
          2,
        );
        light.position.set(Math.sin(a) * 35, 5, Math.cos(a) * 35);
        this.root.add(light);
      }
    }
    this.root.add(ribs, housings, lamps);
    for (const y of [5, 29]) {
      const ring = addMesh(
        this.root,
        new T.TorusGeometry(46.1, 0.22, 6, 128),
        cold,
        0,
        y,
        0,
      );
      ring.rotation.x = Math.PI / 2;
    }
    this.rotor = new T.Group();
    this.rotor.position.set(0, 26.9, 0);
    this.root.add(this.rotor);
    const rotorRing = addMesh(
      this.rotor,
      new T.TorusGeometry(8.5, 0.3, 8, 72),
      metal,
      0,
      0,
      0,
    );
    rotorRing.rotation.x = Math.PI / 2;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const blade = addMesh(
        this.rotor,
        new T.BoxGeometry(4.6, 0.18, 0.75),
        cold,
        Math.sin(a) * 6.1,
        0,
        Math.cos(a) * 6.1,
      );
      blade.rotation.y = a + Math.PI / 2;
    }
    this.contact = new T.Group();
    this.contact.position.y = -0.315;
    const mat = new T.MeshBasicMaterial({
      map: contactMap(),
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    });
    for (const [x, z, w, h] of [
      [0, 0, 25, 20],
      [0, 15, 9, 10],
      [-6, -5, 5, 5],
      [6, -5, 5, 5],
      [-6, 6, 5, 5],
      [6, 6, 5, 5],
    ]) {
      const shadow = addMesh(
        this.contact,
        new T.PlaneGeometry(w, h),
        mat,
        x,
        0,
        z,
      );
      shadow.rotation.x = -Math.PI / 2;
      shadow.castShadow = shadow.receiveShadow = false;
    }
    this.root.add(this.contact);
    const count = quality >= 3 ? 220 : 70,
      positions = new Float32Array(count * 3),
      seeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const a = i * 2.399963,
        r = 10 + ((i * 23) % 330) / 10;
      positions.set(
        [Math.sin(a) * r, 0.5 + ((i * 19) % 240) / 10, Math.cos(a) * r],
        i * 3,
      );
      seeds[i] = i * 0.618;
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.BufferAttribute(positions, 3));
    geometry.setAttribute("seed", new T.BufferAttribute(seeds, 1));
    this.dust = new T.Points(
      geometry,
      new T.ShaderMaterial({
        uniforms: { time: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        vertexShader:
          "attribute float seed;uniform float time;varying float alpha;void main(){vec3 p=position;p.x+=sin(time*.22+seed)*.65;p.z+=cos(time*.18+seed)*.65;p.y=mod(p.y+time*.13,25.);vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp(55./-mv.z,1.,4.);alpha=.12+.16*sin(seed)*sin(seed);}",
        fragmentShader:
          "varying float alpha;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(.59,.81,.85,(1.-smoothstep(.15,1.,d))*alpha);}",
      }),
    );
    this.dust.frustumCulled = false;
    this.root.add(this.dust);
    const sparks = new Float32Array(72 * 3);
    this.sparks = new T.Points(
      new T.BufferGeometry(),
      new T.PointsMaterial({
        color: 0xffb85e,
        size: 0.16,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    this.sparks.geometry.setAttribute(
      "position",
      new T.BufferAttribute(sparks, 3),
    );
    this.sparks.frustumCulled = false;
    this.root.add(this.sparks);
    this.impact = new T.Mesh(
      new T.RingGeometry(1.5, 2.5, 48),
      new T.MeshBasicMaterial({
        color: 0x98927c,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    );
    this.impact.rotation.x = -Math.PI / 2;
    this.impact.position.y = -0.3;
    this.root.add(this.impact);
  }
  frame(s, dt) {
    this.time += dt;
    const dead = s.stage === "victory",
      shutdown = dead ? Math.min(1, s.age / 5.5) : 0;
    this.rotor.rotation.y += dt * 0.18 * (1 - shutdown);
    this.lampMaterial.emissiveIntensity =
      0.65 + Math.sin(this.time * 0.45) * 0.04;
    this.contact.rotation.y = s.bossYaw;
    this.dust.material.uniforms.time.value = this.time;
    this.sparks.visible = dead && s.age > 0.3 && s.age < 5.8;
    if (this.sparks.visible) {
      const positions = this.sparks.geometry.attributes.position;
      for (let i = 0; i < positions.count; i++) {
        const t = (s.age + i * 0.031) % 1.1,
          a = i * 2.399963,
          r = t * (1 + (i % 6));
        positions.setXYZ(
          i,
          Math.sin(a) * r,
          8.3 + 1.2 * t - 4.2 * t * t,
          Math.cos(a) * r - 1,
        );
      }
      positions.needsUpdate = true;
      this.sparks.material.opacity = 0.7 * (1 - shutdown);
    }
    const t = s.age - 2.5;
    this.impact.visible = dead && t > 0 && t < 1.4;
    this.impact.scale.setScalar(1 + Math.max(0, t) * 3.5);
    this.impact.material.opacity = this.impact.visible
      ? 0.22 * (1 - t / 1.4)
      : 0;
  }
}
