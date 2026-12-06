// Appearance state only; packs never change content, collision or saved worlds.
export const RESOURCE_PACKS = Object.freeze([
  {
    id: "voxel",
    name: "DCSMCRAFT Voxel",
    description:
      "Original 16px artwork, block-built models and clear daylight.",
  },
  {
    id: "legacy",
    name: "Legacy 2.35",
    description: "The previous textures, models, weapons and atmosphere.",
  },
  {
    id: "renewed",
    name: "Renewed",
    description: "The original sculpted pixel artwork.",
  },
  { id: "soft", name: "Soft", description: "The earlier soft artwork." },
  {
    id: "classic",
    name: "Classic",
    description: "The original classic artwork.",
  },
  {
    id: "supplied",
    name: "Supplied Assets",
    description: "The previously supplied texture pack.",
  },
]);
let active = "legacy";
export const graphicsPack = () => active;
export const voxelGraphics = () => active === "voxel";
export function selectGraphicsPack(id) {
  active = RESOURCE_PACKS.some((p) => p.id === id) ? id : "voxel";
  return active;
}
// The user's permanent boundary: unknown/custom identities are protected.
export const CORE_CREATURES = new Set([
  "zombie",
  "creeper",
  "spider",
  "skeleton",
  "iron_golem",
  "grazer",
  "woolling",
  "cow",
  "chicken",
  "rabbit",
  "villager",
  "panda",
  "polar_bear",
  "cod",
  "salmon",
  "tropical_fish",
  "pufferfish",
  "squid",
  "dolphin",
  "turtle",
  "drowned",
  "husk",
  "stray",
  "skeleton_horse",
  "shulker",
  "enderman",
  "end_crystal",
  "boat",
]);
export const CORE_WORLD_OBJECTS = new Set([
  "chest",
  "furnace",
  "enchanting_table",
  "brewing_stand",
  "jukebox",
]);
export const canRestyleModel = (id) =>
  CORE_CREATURES.has(id) || CORE_WORLD_OBJECTS.has(id);
export const isProtectedWeapon = (id) =>
  /_spear$/.test(id) ||
  !(
    /^(wooden|stone|iron|golden|diamond|netherite|copper)_/.test(id) ||
    ["bow", "crossbow", "shield", "mace", "trident"].includes(id)
  );
export function originalAppearance(create) {
  const before = active;
  active = "legacy";
  try {
    return create();
  } finally {
    active = before;
  }
}
