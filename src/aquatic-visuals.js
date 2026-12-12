import { cleanFishingVisual } from "./fishing.js";
import * as THREE from "three";
import { bubbleColumn } from "./aquatic.js";
import { createWeaponModel } from "./weapon-models.js";
export class AquaticVisuals {
  constructor(scene) {
    this.root = new THREE.Group();
    scene.add(this.root);
    this.weapons = new Map();
    this.fishing = new Map();
    this.fishingLineMaterial = new THREE.LineBasicMaterial({color:"#c2d4c6",transparent:true,opacity:0.65});
    this.bobberGeometry = new THREE.BoxGeometry(0.13,0.13,0.13);
    this.bobberMaterial = new THREE.MeshBasicMaterial({color:"#e78564"});
    this.wakeMaterial = new THREE.PointsMaterial({color:"#caefff",size:0.055,transparent:true,opacity:0.7});
    this.bubbles = new THREE.Points(
      new THREE.BufferGeometry(),
      new THREE.PointsMaterial({
        color: "#c8ebe9",
        size: 0.07,
        transparent: true,
        opacity: 0.6,
        sizeAttenuation: true,
      }),
    );
    this.bubbles.geometry.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(192 * 3), 3),
    );
    this.root.add(this.bubbles);
    this.bubbles.frustumCulled = false;

  }
  update(g, time) {
    this.root.visible = !!g?.active;
    if (!g?.active) return;
    const list = g.world.aquatic?.projectiles || [],
      ids = new Set(list.map((q) => q.uid));
    for (const [id, m] of this.weapons)
      if (!ids.has(id)) {
        this.root.remove(m);
        m.traverse((o) => {
          o.geometry?.dispose();
          if (o.material) o.material.dispose();
        });
        this.weapons.delete(id);
      }
    for (const q of list) {
      let m = this.weapons.get(q.uid);
      if (!m) {
        m = createWeaponModel("trident");
        if (!m) continue;
        this.weapons.set(q.uid, m);
        this.root.add(m);
      }
      m.position.set(q.x, q.y, q.z);
      m.rotation.set(0, 0, 0);
      if (!q.hit || q.returning) {
        m.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          new THREE.Vector3(q.vx, q.vy, q.vz).normalize(),
        );
      }
    }
    const rods = new Map();
    if (g.player.fishing) rods.set("self",g.player);
    for (const p of g.multiplayer?.remotePoses || [])
      if (p.id !== g.multiplayer.id && p.dimension === g.dimension &&
        cleanFishingVisual(p.fishing) && Math.hypot(p.x-g.player.x,p.z-g.player.z)<56)
        rods.set(p.id,p);
    for (const [id,visual] of this.fishing) {
      if (rods.has(id)) continue;
      this.root.remove(visual.line,visual.bobber,visual.wake);
      visual.line.geometry.dispose();
      visual.wake.geometry.dispose();
      this.fishing.delete(id);
    }
    for (const [id,p] of rods) this.updateFishing(id,p,g,time);
    this.bubbles.visible =
      g.player.inWater && g.settings.particles !== "minimal";
    if (this.bubbles.visible) {
      const a = this.bubbles.geometry.attributes.position.array,
        p = g.player;
      for (let i = 0; i < 192; i++) {
        const x = p.x + Math.sin(i * 43) * 9,
          z = p.z + Math.cos(i * 17) * 9,
          column = i % 16 === 0 ? bubbleColumn(g.world, x, p.y, z) : 0;
        a[i * 3] = x;
        a[i * 3 + 1] = p.y - 6 + ((time * (column ? 2 : 0.2) + i * 0.17) % 12);
        a[i * 3 + 2] = z;
      }
      this.bubbles.geometry.attributes.position.needsUpdate = true;
    }
  }
  updateFishing(id,p,g,time) {
    let v = this.fishing.get(id);
    if (!v) {
      const line = new THREE.Line(new THREE.BufferGeometry(),this.fishingLineMaterial);
      line.geometry.setAttribute("position",new THREE.BufferAttribute(new Float32Array(9),3));
      const bobber = new THREE.Mesh(this.bobberGeometry,this.bobberMaterial);
      const wake = new THREE.Points(new THREE.BufferGeometry(),this.wakeMaterial);
      wake.geometry.setAttribute("position",new THREE.BufferAttribute(new Float32Array(24),3));
      line.frustumCulled = wake.frustumCulled = false;
      v = {line,bobber,wake};
      this.fishing.set(id,v);
      this.root.add(line,bobber,wake);
    }
    const f = p.fishing;
    const dt = (g.tickCount-f.castTick)/Math.max(1,f.landed-f.castTick);
    const flight = Math.max(0,Math.min(1,dt));
    const biting = g.tickCount>=f.bite && g.tickCount<f.bite+40;
    const position = v.bobber.position;
    if (flight < 1 && f.start) {
      position.set(
        f.start[0]+(f.x-f.start[0])*flight,
        f.start[1]+(f.y-f.start[1])*flight+Math.sin(Math.PI*flight)*0.65,
        f.start[2]+(f.z-f.start[2])*flight,
      );
    } else position.set(f.x,f.y+(biting ? -0.2 : Math.sin(time*4)*0.035),f.z);
    const hand = f.offhand ? -0.29 : 0.29;
    const ax = p.x + Math.cos(p.yaw)*hand - Math.sin(p.yaw)*0.28;
    const az = p.z - Math.sin(p.yaw)*hand - Math.cos(p.yaw)*0.28;
    const ay = p.y+(p.crouching ? 1.07 : 1.25);
    const line = v.line.geometry.attributes.position;
    line.setXYZ(0,ax,ay,az);
    line.setXYZ(1,(ax+position.x)/2,(ay+position.y)/2-(flight < 1 ? 0.06 : 0.35),(az+position.z)/2);
    line.setXYZ(2,position.x,position.y,position.z);
    line.needsUpdate = true;
    const approach = f.bite-g.tickCount;
    v.wake.visible = flight >= 1 && approach <= 32 && approach >= -6 && g.settings.particles !== "minimal";
    if (v.wake.visible) {
      const wake = v.wake.geometry.attributes.position;
      const angle = f.x+f.z+f.bite*0.07;
      for (let i = 0; i < wake.count; i++) {
        const d = Math.max(0.04,approach*0.045)+i*0.11;
        wake.setXYZ(i,f.x+Math.cos(angle+(i%2?0.28:-0.28))*d,
          f.y+0.025+Math.sin(i*2+time*12)*0.035,f.z+Math.sin(angle+(i%2?0.28:-0.28))*d);
      }
      wake.needsUpdate = true;
    }
  }

}
