const cropFamilies = [
  ["pumpkin_stem", "Pumpkin Stem", "pumpkin_seeds", "#82ac47", "pumpkin"],
  ["melon_stem", "Melon Stem", "melon_seeds", "#73a44d", "melon"],
];

export function appendFarmBlocks(blocks) {
  let tile = Math.max(...blocks.map((b, i) => (b.artTile ?? i * 3) + 3));
  function add(key, name, color, extra) {
    blocks.push({
      key, name, color, hardness: 0, tier: 0, solid: false,
      transparent: true, edition: true, internal: true,
      artTile: tile, artOwner: true, farmArt: true, ...extra,
    });
    tile += 3;
  }
  add("farmland_moist", "Hydrated Farmland", "#56392f", {
    shape: "farmland", solid: true, drop: "dirt", tool: "shovel", hardness: 0.6,
  });
  for (const [key, name, item, color, fruit] of cropFamilies) {
    const base = blocks.length;
    for (let age = 0; age < 4; age++) {
      add(`${key}__${age}`, name, color, {
        shape: "plant", plant: true, crop: { base, age, item, fruit }, drop: item,
      });
    }
  }
  for (let age = 0; age < 3; age++) {
    const colors = ["#6d943d", "#b0a44d", "#b55f33"];
    for (let facing = 0; facing < 4; facing++) {
      add(`cocoa_${age}_${facing}`, "Cocoa Pod", colors[age], {
        shape: "cocoa", state: { facing }, cocoaAge: age, drop: "cocoa_beans",
      });
    }
  }
  for (let level = 0; level < 9; level++) {
    add(level ? `composter_${level}` : "composter", "Composter", "#a37a4d", {
      shape: "composter", compostLevel: level, solid: true,
      hardness: 0.6, tool: "axe", drop: "composter", internal: level !== 0,
    });
  }
  for (let bites = 0; bites < 7; bites++) {
    add(bites ? `cake_${bites}` : "cake", "Cake", "#f3d9ba", {
      shape: "cake", cakeBites: bites, solid: true,
      drop: "air", internal: bites !== 0,
    });
  }
  for (const state of ["campfire", "campfire_unlit"]) {
    add(state, "Campfire", "#885b35", {
      shape: "campfire", solid: true, hardness: 2, tool: "axe",
      light: state === "campfire" ? 15 : 0, internal: state !== "campfire",
      drop: "charcoal",
    });
  }
}

export const CROP_TRADES = [
  { input: "emerald", cost: 1, output: "pumpkin_seeds", count: 2 },
  { input: "emerald", cost: 1, output: "melon_seeds", count: 2 },
  { input: "emerald", cost: 1, output: "cocoa_beans", count: 3 },
  { input: "pumpkin", cost: 6, output: "emerald", count: 1 },
  { input: "melon", cost: 4, output: "emerald", count: 1 },
];

const compostBands = [
  [0.3, ["beetroot_seeds", "pumpkin_seeds", "melon_seeds", "seeds", "dried_kelp", "kelp", "grass", "sea_pickle_1", "moss_carpet", "sugar_cane"]],
  [0.5, ["melon_slice", "dried_kelp_block", "cactus", "nether_sprouts", "vine", "sugar"]],
  [0.65, ["apple", "beetroot", "carrot", "potato", "cocoa_beans", "wheat", "moss", "pumpkin", "melon", "sweet_berries", "brown_mushroom", "red_mushroom", "nether_wart", "hay_bale", "poppy", "cornflower"]],
  [0.85, ["bread", "cookie", "baked_potato"]],
  [1, ["cake", "pumpkin_pie"]],
];
const compostChances = new Map(compostBands.flatMap(([chance, ids]) => ids.map(id => [id, chance])));
export function compostChance(id) {
  if (!id) return 0;
  if (compostChances.has(id)) return compostChances.get(id);
  if (/(?:_sapling|_leaves|_seeds)$/.test(id)) return 0.3;
  if (/(?:_tulip|_orchid)$/.test(id)) return 0.65;
  return 0;
}

export function appendFarmRecipes({shaped}) {
  shaped("composter", "composter", 1, ["S S", "S S", "SSS"], { S: "oak_slab" });
  shaped("cake", "cake", 1, ["MMM", "SES", "WWW"], {
    M: "milk_bucket", S: "sugar", E: "egg", W: "wheat",
  });
  shaped("campfire", "campfire", 1, [" S ", "SCS", "LLL"], {
    S: "stick", C: ["coal", "charcoal"], L: ["log", "birch_log", "pine_log", "jungle_log", "acacia_log", "dark_oak_log"],
  });
}
