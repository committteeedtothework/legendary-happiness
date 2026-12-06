import { createMobModel as legacyMob } from "./legacy-models.js";
import { finishVoxelObject } from "./voxel-design.js";
import { CORE_CREATURES, originalAppearance } from "./resource-packs.js";
export function createMobModel(entity) {
  if (!CORE_CREATURES.has(entity.type))
    return originalAppearance(() => legacyMob(entity));
  return finishVoxelObject(legacyMob(entity), {
    identity: entity.type,
    kind: "creature",
  });
}
