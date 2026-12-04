import { SSAOPass } from "three/addons/postprocessing/SSAOPass.js";

// Transparent contact decals, beams and energy veils must not become solid
// occluders in the normal/depth prepass. The beauty pass still draws them.
export class ChamberOcclusion extends SSAOPass {
  _overrideVisibility() {
    super._overrideVisibility();
    this.veils = [];
    this.scene.traverse((o) => {
      if (!o.visible || !o.isMesh) return;
      const materials = Array.isArray(o.material) ? o.material : [o.material];
      if (materials.every((m) => m?.transparent)) {
        this.veils.push(o);
        o.visible = false;
      }
    });
  }
  _restoreVisibility() {
    super._restoreVisibility();
    for (const o of this.veils || []) o.visible = true;
    this.veils = [];
  }
}
