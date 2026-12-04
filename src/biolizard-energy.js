import * as T from "three";
import { BIO_ENERGY, biolizardEnergyProfile } from "./biolizard-simulation.js";

const vertex = `attribute float energyPhase;attribute float energyHigh;
varying vec3 local;varying vec3 facing;varying vec3 eye;varying float phase;varying float high;
void main(){local=position;phase=energyPhase;high=energyHigh;
vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.);
facing=normalize(normalMatrix*mat3(instanceMatrix)*normal);eye=normalize(-mv.xyz);
gl_Position=projectionMatrix*mv;}`;
const core = `uniform float time;varying vec3 local;varying vec3 facing;varying vec3 eye;varying float phase;varying float high;
void main(){float t=time*5.+phase;float n=sin(local.x*9.+sin(local.y*11.+t)*2.+t)+cos(local.z*10.-t*.7);
float vein=pow(max(0.,1.-abs(sin(local.y*15.+local.x*8.+sin(local.z*12.+t)*2.-t*2.))),10.);
float rim=pow(1.-abs(dot(normalize(facing),normalize(eye))),2.2);
vec3 energy=mix(vec3(.55,.12,.95),vec3(.16,.55,1.),high);
float filaments=pow(max(0.,1.-abs(sin(local.z*13.+local.x*11.+sin(local.y*19.-t)*2.7+t))),12.);
vec3 color=vec3(.008,.003,.026)+energy*(.13+.08*n+rim*.5)+vec3(.72,.85,1.)*(vein*1.3+filaments*.8);
gl_FragColor=vec4(max(color,vec3(.003)),1.);}`;
const aura = `uniform float time;varying vec3 local;varying vec3 facing;varying vec3 eye;varying float phase;varying float high;
void main(){float rim=pow(1.-abs(dot(normalize(facing),normalize(eye))),2.);
vec3 color=mix(vec3(.65,.22,1.),vec3(.18,.52,1.),high);
gl_FragColor=vec4(color,rim*.34);}`;

export class BiolizardEnergy {
  constructor(scene, quality = 3) {
    this.root = new T.Group();
    this.root.name = "Biolizard dark matter — plasma spheres and lightning";
    this.quality = quality;
    this.capacity = 256;
    const geometry = new T.SphereGeometry(
      1,
      quality >= 3 ? 20 : 12,
      quality >= 3 ? 14 : 8,
    );
    this.phases = new T.InstancedBufferAttribute(
      new Float32Array(this.capacity),
      1,
    );
    this.heights = new T.InstancedBufferAttribute(
      new Float32Array(this.capacity),
      1,
    );
    geometry.setAttribute("energyPhase", this.phases);
    geometry.setAttribute("energyHigh", this.heights);
    const material = new T.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: vertex,
      fragmentShader: core,
    });
    this.orbs = new T.InstancedMesh(geometry, material, this.capacity);
    this.orbs.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.orbs.frustumCulled = false;
    const haloMaterial = new T.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: vertex.replace(
        "vec4(position,1.)",
        "vec4(position*1.24,1.)",
      ),
      fragmentShader: aura,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.BackSide,
    });
    this.halos = new T.InstancedMesh(geometry, haloMaterial, this.capacity);
    this.halos.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.halos.frustumCulled = false;
    this.root.add(this.orbs, this.halos);
    this.linePositions = new Float32Array(8192 * 3);
    this.lineColors = new Float32Array(8192 * 3);
    const lines = new T.BufferGeometry();
    lines.setAttribute(
      "position",
      new T.BufferAttribute(this.linePositions, 3).setUsage(T.DynamicDrawUsage),
    );
    lines.setAttribute(
      "color",
      new T.BufferAttribute(this.lineColors, 3).setUsage(T.DynamicDrawUsage),
    );
    this.lightning = new T.LineSegments(
      lines,
      new T.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    this.lightning.frustumCulled = false;
    this.root.add(this.lightning);
    this.dummy = new T.Object3D();
    scene.add(this.root);
    this.orbs.count = this.halos.count = 0;
    lines.setDrawRange(0, 0);
  }
  frame(s) {
    let count = 0,
      line = 0;
    const add = (x, y, z, r, high, phase) => {
      if (count >= this.capacity) return;
      this.dummy.position.set(x, y, z);
      this.dummy.rotation.set(phase * 0.8, phase * 1.3, phase * 0.25);
      this.dummy.scale.setScalar(r);
      this.dummy.updateMatrix();
      this.orbs.setMatrixAt(count, this.dummy.matrix);
      this.phases.setX(count, phase);
      this.heights.setX(count, +!!high);
      count++;
    };
    for (const q of s.projectiles) {
      if (q.kind !== "pulse") {
        add(q.x, q.y, q.z, 1.08, q.high, q.age);
        continue;
      }
      const profile = biolizardEnergyProfile(q.high),
        n = q.high ? 64 : 96,
        offset = (q.volleyId || 0) * 0.083,
        radius = q.ringRadius;
      for (let i = 0; i < n; i++) {
        const a = (i * Math.PI * 2) / n + offset,
          next = ((i + 1) * Math.PI * 2) / n + offset;
        add(
          Math.sin(a) * radius,
          profile.y,
          Math.cos(a) * radius,
          profile.radius,
          q.high,
          i * 0.17 + (q.volleyId || 0),
        );
        let last = [Math.sin(a) * radius, profile.y, Math.cos(a) * radius];
        for (let j = 1; j <= 4; j++) {
          const t = j / 4,
            theta = a + (next - a) * t,
            jitter =
              j === 4 ? 0 : Math.sin(i * 17 + j * 43 + s.time * 13) * 0.32,
            p = [
              Math.sin(theta) * (radius + jitter),
              profile.y +
                jitter * 0.7 +
                Math.sin(t * Math.PI) * profile.radius * 1.35,
              Math.cos(theta) * (radius + jitter),
            ];
          if (line + 6 <= this.linePositions.length) {
            this.linePositions.set(last, line);
            this.linePositions.set(p, line + 3);
            const color = q.high ? [0.35, 0.65, 1] : [0.8, 0.32, 1];
            this.lineColors.set(color, line);
            this.lineColors.set(color, line + 3);
            line += 6;
          }
          last = p;
        }
      }
    }
    if (s.volley) {
      const t = Math.min(1, s.volley.age / BIO_ENERGY.charge),
        a = s.volley.angle;
      add(
        Math.sin(a) * 23,
        1.65,
        Math.cos(a) * 23,
        0.22 + t * 0.8,
        s.volley.high,
        s.time,
      );
    }
    this.orbs.count = this.halos.count = count;
    this.orbs.instanceMatrix.needsUpdate = true;
    this.halos.instanceMatrix.array.set(this.orbs.instanceMatrix.array);
    this.halos.instanceMatrix.needsUpdate = true;
    this.phases.needsUpdate = this.heights.needsUpdate = true;
    this.orbs.material.uniforms.time.value =
      this.halos.material.uniforms.time.value = s.time;
    this.lightning.geometry.setDrawRange(0, line / 3);
    this.lightning.geometry.attributes.position.needsUpdate = true;
    this.lightning.geometry.attributes.color.needsUpdate = true;
    this.visibleOrbs = count;
  }
}
