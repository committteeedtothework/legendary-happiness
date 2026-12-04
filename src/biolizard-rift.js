import * as T from "three";

export const RIFT_COLLAPSE_DURATION = 2.8;
// Deterministic cosmetic debris. Never creates blocks, items or collision bodies.
export function riftShardState(index, age) {
  const a = index * 2.399963229728653,
    speed = 3.5 + ((index * 17) % 41) / 6,
    t = Math.max(0, age - 0.16),
    up = 2.5 + ((index * 13) % 31) / 5;
  return {
    x: Math.sin(a) * speed * t,
    y: up * t - 5.5 * t * t,
    z: Math.cos(a) * speed * t,
    scale: t > 0 ? (0.5 + (index % 5) * 0.16) * Math.min(1, t * 14) : 0,
    rotation: a + t * (2 + (index % 7)),
  };
}

export class RiftCollapse {
  constructor(scene, site, rift, count = 112) {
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
    const t = this.age;
    this.rift.visible = t < 0.3;
    this.rift.scale.set(Math.max(0.01, 1 - t / 0.28), 1 + t * 0.6, 1);
    this.wave.visible = t > 0.12 && t < 1.1;
    this.wave.scale.setScalar(1 + Math.max(0, t - 0.12) * 13);
    this.wave.material.opacity = Math.max(0, 0.8 * (1 - t / 1.1));
    this.flash.intensity = 240 * Math.exp(-Math.max(0, t - 0.14) * 9);
    this.material.opacity = Math.min(0.95, Math.max(0, (2.8 - t) / 1.1));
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
