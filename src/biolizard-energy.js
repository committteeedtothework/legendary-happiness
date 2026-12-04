import * as T from "three";
import { BIO_ENERGY } from "./biolizard-simulation.js";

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
    this.capacity = 32;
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
    const orb = (x, y, z, radius, high, phase) => {
      add(x, y, z, radius, high, phase);
      // Three broken, animated arcs cling to this ball rather than joining
      // copies around the arena. The visible radius matches collision.
      for (let arc = 0; arc < 3; arc++) {
        let previous;
        for (let j = 0; j <= 16; j++) {
          const theta =
              (j / 16) * Math.PI * 1.7 + s.time * (1.1 + arc * 0.3) + phase,
            r = radius * (1.08 + Math.sin(j * 19 + s.time * 24 + arc) * 0.08),
            bend = Math.sin(theta * 3 + s.time * 8) * r * 0.14;
          const point =
            arc === 0
              ? [x + Math.sin(theta) * r, y + Math.cos(theta) * r, z + bend]
              : arc === 1
                ? [x + bend, y + Math.cos(theta) * r, z + Math.sin(theta) * r]
                : [x + Math.sin(theta) * r, y + bend, z + Math.cos(theta) * r];
          if (previous && line + 6 <= this.linePositions.length) {
            this.linePositions.set(previous, line);
            this.linePositions.set(point, line + 3);
            const color = high ? [0.4, 0.7, 1] : [0.8, 0.32, 1];
            this.lineColors.set(color, line);
            this.lineColors.set(color, line + 3);
            line += 6;
          }
          previous = point;
        }
      }
    };
    for (const q of s.projectiles) {
      const legacy = q.kind === "pulse",
        a = s.player.angle;
      orb(
        legacy ? Math.sin(a) * q.ringRadius : q.x,
        q.y,
        legacy ? Math.cos(a) * q.ringRadius : q.z,
        q.kind === "mouth" || legacy ? BIO_ENERGY.highRadius : 1.08,
        q.high,
        q.age,
      );
    }
    if (s.volley) {
      const t = Math.min(1, s.volley.age / BIO_ENERGY.charge),
        a = s.volley.angle;
      orb(
        Math.sin(a) * BIO_ENERGY.mouthRadius,
        BIO_ENERGY.highY,
        Math.cos(a) * BIO_ENERGY.mouthRadius,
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
