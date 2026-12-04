import * as T from "three";
const direction = new T.Vector3(),
  right = new T.Vector3(),
  up = new T.Vector3(),
  target = new T.Vector3(),
  worldUp = new T.Vector3(0, 1, 0);
export function stabilizeTitanShadow(light, focus, offset, resolution) {
  direction.copy(offset).normalize();
  right.crossVectors(worldUp, direction).normalize();
  up.crossVectors(direction, right).normalize();
  const camera = light.shadow.camera,
    step = (camera.right - camera.left) / Math.max(1, resolution);
  target.copy(focus);
  const x = target.dot(right),
    y = target.dot(up);
  target
    .addScaledVector(right, Math.round(x / step) * step - x)
    .addScaledVector(up, Math.round(y / step) * step - y);
  light.target.position.copy(target);
  light.position.copy(target).add(offset);
}

// Keep the useful volume around both combatants instead of spreading texels
// across the entire map. Quantized extents and texel-snapped focus reduce crawl.
export function fitArenaShadow(light, focus, offset, resolution, halfExtent) {
  const half = Math.ceil(Math.max(80, Math.min(360, halfExtent)) / 16) * 16;
  const c = light.shadow.camera;
  if (c.right !== half || c.far !== Math.ceil(offset.length() + half * 2)) {
    Object.assign(c, {
      left: -half,
      right: half,
      top: half,
      bottom: -half,
      near: 0.5,
      far: Math.ceil(offset.length() + half * 2),
    });
    c.updateProjectionMatrix();
  }
  light.shadow.normalBias = Math.min(0.12, ((half * 2) / resolution) * 0.18);
  light.shadow.bias = -0.00008;
  light.shadow.radius = 2;
  stabilizeTitanShadow(light, focus, offset, resolution);
}
