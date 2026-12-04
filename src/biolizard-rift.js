import * as T from "three";

export const RIFT_COLLAPSE_DURATION = 6.4;
export const RIFT_BURST_AT = 1.1;
// Deterministic cosmetic debris. Never creates blocks, items or collision bodies.
export function riftShardState(index, age) {
  const a = index * 2.399963229728653,
    speed = 3.5 + ((index * 17) % 41) / 6,
    t = Math.max(0, age - RIFT_BURST_AT),
    up = 2.5 + ((index * 13) % 31) / 5;
  return {
    x: (Math.sin(a) * speed * (1 - Math.exp(-t * 0.65))) / 0.65,
    y: Math.max(-2.15, up * t - 1.2 * t * t),
    z: (Math.cos(a) * speed * (1 - Math.exp(-t * 0.65))) / 0.65,
    scale: t > 0 ? (0.5 + (index % 5) * 0.16) * Math.min(1, t * 14) : 0,
    rotation: a + t * (0.65 + (index % 5) * 0.18),
  };
}

export class RiftCollapse {
  constructor(scene, site, rift, count = 112, onBurst) {
    this.onBurst = onBurst;
    this.burst = false;
    this.age = 0;
    this.root = new T.Group();
    this.root.name = "Closing anomaly — cosmetic rift shards";
    this.root.position.set(site.x, site.y + 2.3, site.z);
    this.rift = rift;
    rift.removeFromParent();
    rift.visible = true;
    rift.position.set(0, -2.3, 0);
    this.root.add(rift);
    const geometry = new T.TetrahedronGeometry(0.23);
    geometry.scale(0.55, 1.8, 0.28);
    this.material = new T.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
    });
    this.shards = new T.InstancedMesh(geometry, this.material, count);
    this.shards.frustumCulled = false;
    this.shards.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const palette = [0xa8faff, 0x45cfff, 0xe7b5ff, 0x9b8aff];
    for (let i = 0; i < count; i++)
      this.shards.setColorAt(i, new T.Color(palette[i % palette.length]));
    this.root.add(this.shards);
    this.wave = new T.Mesh(
      new T.TorusGeometry(0.7, 0.035, 5, 64),
      new T.MeshBasicMaterial({
        color: 0x97eaff,
        transparent: true,
        opacity: 0.8,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.wave.rotation.y = rift.rotation.y;
    this.root.add(this.wave);
    rift.traverse((o) => {
      if (o.isPointLight) this.flash = o;
    });
    this.flash ||= new T.PointLight(0x84dfff, 240, 17, 2);
    this.flash.removeFromParent();
    this.flash.position.set(0, 0.3, 0);
    this.flash.color.set(0x84dfff);
    this.flash.distance = 17;
    this.root.add(this.flash);
    this.dummy = new T.Object3D();
    scene.add(this.root);
    this.update(0);
  }
  update(dt) {
    if (this.disposed) return false;
    this.age += Math.max(0, Math.min(0.1, dt));
    if (this.age >= RIFT_COLLAPSE_DURATION) {
      this.dispose();
      return false;
    }
    const t = this.age,
      charge = Math.min(1, t / RIFT_BURST_AT),
      after = Math.max(0, t - RIFT_BURST_AT);
    if (!this.burst && t >= RIFT_BURST_AT) {
      this.burst = true;
      this.onBurst?.();
    }
    this.rift.visible = !this.burst;
    this.rift.scale.set(
      Math.max(0.02, 1 - 0.98 * charge * charge),
      1 + 0.22 * charge,
      1,
    );
    const time = this.rift.userData.material?.uniforms?.time;
    if (time) time.value += dt;
    this.wave.visible = this.burst && after < 2.2;
    this.wave.scale.setScalar(1 + 9 * (1 - Math.exp(-after * 1.3)));
    this.wave.material.opacity = 0.85 * Math.max(0, 1 - after / 2.2) ** 2;
    this.flash.intensity = this.burst
      ? 320 * Math.exp(-after * 4.8)
      : 4 + 40 * charge * charge;
    this.material.opacity =
      0.85 * Math.min(1, Math.max(0, (RIFT_COLLAPSE_DURATION - t) / 2));
    for (let i = 0; i < this.shards.count; i++) {
      const p = riftShardState(i, t);
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(p.rotation, p.rotation * 0.7, p.rotation * 1.3);
      this.dummy.scale.setScalar(p.scale);
      this.dummy.updateMatrix();
      this.shards.setMatrixAt(i, this.dummy.matrix);
    }
    this.shards.instanceMatrix.needsUpdate = true;
    return true;
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.onBurst = null;
    const geometries = new Set(),
      materials = new Set();
    this.root.traverse((o) => {
      if (o.geometry) geometries.add(o.geometry);
      for (const m of Array.isArray(o.material) ? o.material : [o.material])
        if (m) materials.add(m);
      o.shadow?.dispose();
    });
    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    this.root.removeFromParent();
    this.root.clear();
  }
}
