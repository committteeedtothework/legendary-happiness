export const ERA_BIOMES = Object.freeze({
  fern_jungle: {
    name: "Jurassic Fern Jungle",
    tree: "cycad",
    density: 0.04,
    tint: [0.72, 1.12, 0.66],
  },
  primordial_wetlands: {
    name: "Primordial Wetlands",
    tree: "cycad",
    density: 0.028,
    tint: [0.68, 1.04, 0.7],
  },
  amber_highlands: {
    name: "Amber Highlands",
    tree: "conifer",
    density: 0.02,
    tint: [1.04, 1.05, 0.73],
  },
  volcanic_steppe: {
    name: "Volcanic Steppe",
    density: 0.005,
    tint: [1.04, 0.9, 0.76],
  },
  prehistoric_coast: {
    name: "Prehistoric Coast",
    density: 0.006,
    tint: [0.78, 1.08, 0.84],
  },
  neon_metropolis: {
    name: "Neon Metropolis",
    density: 0,
    tint: [0.82, 0.94, 1.1],
  },
  chrome_badlands: {
    name: "Chrome Badlands",
    density: 0,
    tint: [0.83, 0.91, 1.06],
  },
  reclaimed_gardens: {
    name: "Reclaimed Sky Gardens",
    density: 0.012,
    tint: [0.73, 1.05, 0.94],
  },
  neon_coast: { name: "Neon Coast", density: 0, tint: [0.79, 0.96, 1.12] },
});
const blocks = [
  [
    "prehistoric_turf",
    "Prehistoric Turf",
    "#527b35",
    0.6,
    "shovel",
    { drop: "prehistoric_soil" },
  ],
  ["prehistoric_soil", "Prehistoric Soil", "#6c5038", 0.5, "shovel", {}],
  ["cycad_log", "Cycad Trunk", "#736046", 2, "axe", {}],
  [
    "cycad_leaves",
    "Cycad Fronds",
    "#3d783b",
    0.2,
    null,
    { foliage: true, transparent: true },
  ],
  [
    "giant_fern",
    "Giant Fern",
    "#5b9b46",
    0,
    null,
    { solid: false, transparent: true, plant: true },
  ],
  [
    "horsetail",
    "Prehistoric Horsetail",
    "#77a24c",
    0,
    null,
    { solid: false, transparent: true, plant: true },
  ],
  [
    "amber_ore",
    "Amber Ore",
    "#b98537",
    3,
    "pickaxe",
    { drop: "amber_shard", tier: 1 },
  ],
  [
    "fossil_stone",
    "Fossil Stone",
    "#8f967e",
    2,
    "pickaxe",
    { drop: "ancient_fossil", tier: 1 },
  ],
  ["amber_block", "Amber Block", "#db9c3d", 1.5, "pickaxe", { light: 4 }],
  ["cycad_planks", "Cycad Planks", "#aa8860", 2, "axe", {}],
  [
    "chrome_ore",
    "Chrome Ore",
    "#9ab5c7",
    3,
    "pickaxe",
    { drop: "raw_chrome", tier: 2 },
  ],
  ["chrome_block", "Chrome Block", "#c1d9e5", 4, "pickaxe", { tier: 2 }],
  ["chrome_bricks", "Chrome Bricks", "#8ba4ba", 2, "pickaxe", { tier: 1 }],
  ["carbon_panel", "Carbon Panel", "#283440", 2, "pickaxe", { tier: 1 }],
  ["circuit_soil", "Circuit Soil", "#425a65", 0.8, "shovel", {}],
  ["neon_turf", "Neon Moss", "#387a76", 0.6, "shovel", {}],
  [
    "neon_glass",
    "Neon Glass",
    "#63cad8",
    0.4,
    null,
    { transparent: true, light: 3 },
  ],
  ["neon_cyan", "Cyan Neon Strip", "#62e4ed", 0.5, "pickaxe", { light: 12 }],
  [
    "neon_magenta",
    "Magenta Neon Strip",
    "#e861ba",
    0.5,
    "pickaxe",
    { light: 12 },
  ],
  ["city_asphalt", "City Asphalt", "#3d4652", 1.5, "pickaxe", {}],
  [
    "circuit_block",
    "Circuit Block",
    "#376d66",
    1.5,
    "pickaxe",
    { drop: "circuit_board", tier: 1 },
  ],
  [
    "scrap_heap",
    "Scrap Metal Heap",
    "#6a7478",
    1.5,
    "pickaxe",
    { drop: "chrome_scrap", tier: 1 },
  ],
];
export function appendEraBlocks(registry) {
  let art = Math.max(...registry.map((b, i) => (b.artTile ?? i * 3) + 3));
  for (const [key, name, color, hardness, tool, extra] of blocks) {
    registry.push({
      key,
      name,
      color,
      hardness,
      tool,
      tier: 0,
      solid: true,
      transparent: false,
      drop: key,
      eraContent: true,
      artOwner: false,
      artTile: art,
      ...extra,
    });
    art += 3;
  }
}
export const ERA_MOBS = Object.freeze({
  triceratops: {
    name: "Triceratops",
    era: "past",
    health: 55,
    width: 1.5,
    height: 1.9,
    speed: 1.5,
    damage: 8,
    neutral: true,
    noSunBurn: true,
    voice: "cow",
  },
  stegosaurus: {
    name: "Stegosaurus",
    era: "past",
    health: 65,
    width: 1.5,
    height: 2.3,
    speed: 1.2,
    damage: 7,
    neutral: true,
    noSunBurn: true,
    voice: "cow",
  },
  brachiosaurus: {
    name: "Brachiosaurus",
    era: "past",
    health: 100,
    width: 1.9,
    height: 4.8,
    speed: 0.85,
    damage: 10,
    neutral: true,
    noSunBurn: true,
    voice: "cow",
  },
  velociraptor: {
    name: "Velociraptor",
    era: "past",
    health: 26,
    width: 0.7,
    height: 1.4,
    speed: 4.3,
    damage: 4,
    hostile: true,
    noSunBurn: true,
    voice: "tiger",
  },
  tyrannosaurus: {
    name: "Tyrannosaurus",
    era: "past",
    health: 120,
    width: 1.8,
    height: 3.7,
    speed: 2.8,
    damage: 12,
    hostile: true,
    noSunBurn: true,
    voice: "tiger",
  },
  pteranodon: {
    name: "Pteranodon",
    era: "past",
    health: 20,
    width: 1.3,
    height: 1.1,
    speed: 1.7,
    flying: true,
    noSunBurn: true,
    voice: "chicken",
  },
  mammoth: {
    name: "Woolly Mammoth",
    era: "past",
    health: 85,
    width: 1.8,
    height: 2.9,
    speed: 1.2,
    damage: 10,
    neutral: true,
    noSunBurn: true,
    voice: "cow",
  },
  saber_cat: {
    name: "Saber-toothed Cat",
    era: "past",
    health: 38,
    width: 0.9,
    height: 1.2,
    speed: 3.7,
    damage: 7,
    neutral: true,
    noSunBurn: true,
    voice: "tiger",
  },
  maintenance_drone: {
    name: "Maintenance Drone",
    era: "future",
    health: 18,
    width: 0.7,
    height: 0.9,
    speed: 1.5,
    flying: true,
    noSunBurn: true,
    voice: "blaze",
  },
  courier_bot: {
    name: "Courier Robot",
    era: "future",
    health: 28,
    width: 0.7,
    height: 1.8,
    speed: 1.6,
    noSunBurn: true,
    voice: "iron_golem",
  },
  neon_citizen: {
    name: "Neon Citizen",
    era: "future",
    health: 32,
    width: 0.65,
    height: 1.9,
    speed: 1.2,
    damage: 4,
    neutral: true,
    noSunBurn: true,
    voice: "villager",
  },
  security_drone: {
    name: "Security Drone",
    era: "future",
    health: 32,
    width: 0.85,
    height: 1.1,
    speed: 2.3,
    damage: 5,
    flying: true,
    hostile: true,
    noSunBurn: true,
    voice: "blaze",
  },
  chrome_sentinel: {
    name: "Chrome Sentinel",
    era: "future",
    health: 75,
    width: 1.1,
    height: 2.6,
    speed: 1.7,
    damage: 9,
    hostile: true,
    noSunBurn: true,
    voice: "iron_golem",
  },
  scrap_hound: {
    name: "Scrap Hound",
    era: "future",
    health: 30,
    width: 0.85,
    height: 1.1,
    speed: 3.8,
    damage: 5,
    hostile: true,
    noSunBurn: true,
    voice: "tiger",
  },
});
export function appendEraContent({
  ITEMS,
  CREATIVE_ITEMS,
  RECIPES,
  SMELTS,
  FUELS,
  MOB_INFO,
  HOSTILE_TYPES,
}) {
  const item = (key, name, color, extra = {}) => {
    ITEMS[key] = { key, name, color, stack: 64, ...extra };
    CREATIVE_ITEMS.push(key);
  };
  for (const [key, name, color] of [
    ["amber_shard", "Amber Shard", "#e4b24d"],
    ["ancient_fossil", "Ancient Fossil", "#dbd3b2"],
    ["raw_chrome", "Raw Chrome", "#8ea8b8"],
    ["chrome_ingot", "Chrome Ingot", "#ccedf3"],
    ["chrome_scrap", "Chrome Scrap", "#92acb8"],
    ["circuit_board", "Circuit Board", "#63b9a5"],
    ["power_cell", "Power Cell", "#78e6eb"],
  ])
    item(key, name, color);
  for (const [key, name, color] of blocks) {
    CREATIVE_ITEMS.push(key);
  }
  item("chrome_sword", "Chrome Sword", "#c5edf5", {
    stack: 1,
    tool: "sword",
    attack: 8,
    speed: 1.6,
    tier: 4,
    durability: 1900,
  });
  item("chrome_spear", "Chrome Spear", "#c5edf5", {
    stack: 1,
    tool: "spear",
    attack: 7,
    speed: 1,
    tier: 4,
    durability: 1700,
    reach: 5.5,
  });
  item("chrome_pickaxe", "Chrome Pickaxe", "#c5edf5", {
    stack: 1,
    tool: "pickaxe",
    attack: 5,
    speed: 1.2,
    tier: 4,
    durability: 1900,
  });
  item("chrome_bow", "Chrome Bow", "#a4dce9", {
    stack: 1,
    weaponKind: "bow",
    durability: 700,
    chromeBow: true,
  });
  item("chrome_arrow", "Chrome Arrow", "#c5edf5", {
    stack: 64,
    chromeArrow: true,
  });
  for (const [type, m] of Object.entries(ERA_MOBS)) {
    MOB_INFO[type] = {
      ...m,
      voice:
        m.era === "future"
          ? "era_robot"
          : type === "pteranodon"
            ? "era_ptera"
            : type === "mammoth"
              ? "era_mammoth"
              : "era_dinosaur",
    };
    if (m.hostile) HOSTILE_TYPES.add(type);
    item(
      type + "_spawn_egg",
      m.name + " Spawn Egg",
      m.era === "past" ? "#86a760" : "#6fbac5",
      { spawnType: type, creativeOnly: true },
    );
  }
  const shaped = (id, result, count, pattern, key) =>
    RECIPES.push({ id, result, count, pattern, key });
  shaped("chrome_sword", "chrome_sword", 1, ["C", "C", "S"], {
    C: "chrome_ingot",
    S: "stick",
  });
  shaped("chrome_pickaxe", "chrome_pickaxe", 1, ["CCC", " S ", " S "], {
    C: "chrome_ingot",
    S: "stick",
  });
  shaped("chrome_spear", "chrome_spear", 1, ["  C", " S ", "S  "], {
    C: "chrome_ingot",
    S: "stick",
  });
  shaped("chrome_bow", "chrome_bow", 1, [" CS", "CPS", " CS"], {
    C: "chrome_ingot",
    P: "power_cell",
    S: "string",
  });
  shaped("chrome_arrows", "chrome_arrow", 8, ["C", "S", "F"], {
    C: "chrome_ingot",
    S: "stick",
    F: "feather",
  });
  shaped("power_cell", "power_cell", 2, [" C ", "CRC", " C "], {
    C: "copper_ingot",
    R: "redstone",
  });
  shaped("chrome_block", "chrome_block", 1, ["CCC", "CCC", "CCC"], {
    C: "chrome_ingot",
  });
  RECIPES.push(
    {
      id: "chrome_unblock",
      result: "chrome_ingot",
      count: 9,
      ingredients: ["chrome_block"],
    },
    {
      id: "chrome_scraps",
      result: "chrome_ingot",
      count: 1,
      ingredients: Array(4).fill("chrome_scrap"),
    },
  );
  shaped("chrome_bricks", "chrome_bricks", 8, ["CC", "CC"], {
    C: "chrome_ingot",
  });
  shaped("neon_cyan", "neon_cyan", 4, ["CGC"], {
    C: "circuit_board",
    G: "glass",
  });
  shaped("neon_magenta", "neon_magenta", 4, ["CPC"], {
    C: "circuit_board",
    P: "amethyst_shard",
  });
  shaped("neon_glass", "neon_glass", 8, ["GGG", "GCG", "GGG"], {
    G: "glass",
    C: "circuit_board",
  });
  shaped("carbon_panel", "carbon_panel", 8, ["CC", "CC"], { C: "coal" });
  shaped("cycad_planks", "cycad_planks", 4, ["L"], { L: "cycad_log" });
  shaped("amber_block", "amber_block", 1, ["AA", "AA"], { A: "amber_shard" });
  // The new wood supports basic survival crafting without changing old recipes.
  for (const r of [...RECIPES])
    if (r.pattern && Object.values(r.key).includes("planks")) {
      const allowed = [
        "stick",
        "crafting_table",
        "chest",
        "wooden_pickaxe",
        "wooden_axe",
        "wooden_sword",
        "wooden_shovel",
        "wooden_hoe",
        "bowl",
        "oak_boat",
      ];
      if (allowed.includes(r.result))
        RECIPES.push({
          ...r,
          id: "cycad_" + r.id,
          key: Object.fromEntries(
            Object.entries(r.key).map(([k, v]) => [
              k,
              v === "planks" ? "cycad_planks" : v,
            ]),
          ),
        });
    }
  SMELTS.cycad_log = "charcoal";
  SMELTS.raw_chrome = "chrome_ingot";
  FUELS.cycad_log = 300;
  FUELS.cycad_planks = 300;
  // The base catalog has already appended its blocks; move new entries to the
  // very end so old Creative indices stay stable.
  const extra = new Set([
    ...blocks.map((b) => b[0]),
    ...Object.keys(ERA_MOBS).map((k) => k + "_spawn_egg"),
    "amber_shard",
    "ancient_fossil",
    "raw_chrome",
    "chrome_ingot",
    "chrome_scrap",
    "circuit_board",
    "power_cell",
    "chrome_sword",
    "chrome_spear",
    "chrome_pickaxe",
    "chrome_bow",
    "chrome_arrow",
  ]);
  const added = [...new Set(CREATIVE_ITEMS.filter((k) => extra.has(k)))];
  for (let i = CREATIVE_ITEMS.length - 1; i >= 0; i--)
    if (extra.has(CREATIVE_ITEMS[i])) CREATIVE_ITEMS.splice(i, 1);
  CREATIVE_ITEMS.push(...added);
}
