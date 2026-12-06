import { makeAtlas as previousAtlas } from "./legacy-textures.js";
import { selectGraphicsPack } from "./resource-packs.js";
import { paintVoxelAtlas } from "./voxel-atlas.js";
export {
  TILE,
  COLS,
  ROWS,
  crackTextures,
  setModelIconSource,
  itemIconCanvas,
  iconURL,
} from "./legacy-textures.js";
export function makeAtlas(pack = "voxel") {
  const selected = selectGraphicsPack(pack),
    atlas = previousAtlas(
      selected === "legacy" || selected === "voxel" ? "renewed" : selected,
    );
  if (selected === "voxel") paintVoxelAtlas(atlas.canvas);
  atlas.texture.userData.blockAtlas = true;
  atlas.pack = selected;
  atlas.texture.needsUpdate = true;
  return atlas;
}
