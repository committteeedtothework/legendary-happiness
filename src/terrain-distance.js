export const MAX_RENDER_DISTANCE = 32;
export const DETAIL_RADIUS = 8;
export const FULL_DETAIL_RADIUS = 4;

export function terrainViewRadius(settings, radius = settings.renderDistance) {
  return settings.distantTerrain === false ? Math.min(radius, 6) : radius;
}

export function terrainPriority(horizon, distance) {
  return horizon ? 2 + distance * 0.42 : distance;
}
