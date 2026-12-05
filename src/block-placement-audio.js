import { BLOCKS, B } from "./data.js";
// Original full-rate PCM. Texture/state/shape variants resolve to their physical
// material; a new, unrecognized base block gets its own stable sound identity.
const presets = {
  stone: [125, 0.24, 0.52, 9200, 29],
  wood: [175, 0.35, 0.3, 6600, 24],
  bark: [145, 0.27, 0.44, 7000, 26],
  soil: [90, 0.08, 0.65, 6800, 24],
  sand: [72, 0.04, 0.72, 8500, 22],
  gravel: [145, 0.11, 0.66, 10400, 34],
  glass: [920, 0.24, 0.16, 13500, 14],
  metal: [360, 0.32, 0.21, 12200, 18],
  crystal: [780, 0.3, 0.13, 13200, 12],
  cloth: [82, 0.035, 0.68, 4300, 28],
  foliage: [135, 0.045, 0.68, 10000, 28],
  snow: [95, 0.06, 0.72, 6800, 23],
  ice: [610, 0.19, 0.31, 11200, 20],
  ceramic: [310, 0.28, 0.32, 10000, 26],
  soft: [115, 0.1, 0.52, 5800, 22],
  water: [250, 0.13, 0.48, 8000, 18],
  machine: [205, 0.34, 0.3, 11200, 21],
};
const hash = (s) => {
  let n = 2166136261;
  for (const c of s) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  return n >>> 0;
};
const cache = new Map();
export function placementMaterial(surface = "grass") {
  const b =
    typeof surface === "number"
      ? BLOCKS[surface]
      : typeof surface === "object"
        ? surface
        : BLOCKS[B[surface]];
  let key =
    b?.materialKey ||
    BLOCKS[b?.editionBase]?.key ||
    b?.door?.item ||
    b?.key ||
    String(surface);
  key = key
    .replace(/(?:_\d+)?_(?:open|closed)_(?:upper|lower)$/, "")
    .replace(/__.*$/, "");
  if (/deepslate.*ore/.test(key)) return "deepslate";
  if (/(?:^|_)ore$/.test(key))
    return /hellfire|brimstone/.test(key) ? "cinderstone" : "stone";
  for (const [pattern, material] of [
    [/concrete_powder/, "concrete_powder"],
    [/concrete/, "concrete"],
    [/wool|carpet|^bed$/, "wool"],
    [/terracotta/, "terracotta"],
    [/stained_glass|glass_pane|^glass$/, "glass"],
    [/copper/, "copper"],
    [/iron|anvil|cauldron|mine_rail|brewing_stand|chain|lantern/, "iron"],
    [/gold/, "gold"],
    [/netherite|ancient_debris/, "netherite"],
    [/hellfire.*(?:alloy|block)/, "hellfire"],
    [/amethyst/, "amethyst"],
    [/diamond/, "diamond"],
    [/emerald/, "emerald"],
    [/lapis/, "lapis"],
    [/quartz/, "quartz"],
    [/prismarine|sea_lantern|conduit/, "prismarine"],
    [/obsidian/, "obsidian"],
    [/granite/, "granite"],
    [/diorite/, "diorite"],
    [/andesite/, "andesite"],
    [/deepslate/, "deepslate"],
    [/blackstone/, "blackstone"],
    [/basalt/, "basalt"],
    [/tuff/, "tuff"],
    [/calcite/, "calcite"],
    [/sandstone/, "sandstone"],
    [/^sand$|red_sand$|soul_sand/, "sand"],
    [/gravel/, "gravel"],
    [/stone_brick|cobble|smooth_stone|infested_stone|^stone$|furnace/, "stone"],
    [/nether_brick/, "nether_brick"],
    [/cinder_brick/, "cinder_brick"],
    [/resin_brick/, "resin_brick"],
    [/^brick(?:s|_|$)|flower_pot/, "brick"],
    [/log|_wood$|hyphae|_stem$|stripped_/, "bark"],
    [
      /planks|fence|stairs|slab|trapdoor|door|chest|barrel|bookshelf|crafting_table|jukebox|ladder/,
      "wood",
    ],
    [
      /leaves|sapling|azalea|bush|flower|tulip|poppy|orchid|dandelion|fern|roots|lichen|seagrass|kelp|crop|vine|sugar_cane|bamboo/,
      "foliage",
    ],
    [/packed_ice|blue_ice|^ice$/, "ice"],
    [/snow/, "snow"],
    [/grass|moss/, "grass"],
    [/dirt|farmland|path|mud/, "soil"],
    [/time_machine/, "time_machine"],
  ])
    if (pattern.test(key)) return material;
  return key
    .replace(
      /^(?:waxed_|exposed_|weathered_|oxidized_|polished_|chiseled_|cracked_|mossy_|smooth_|cut_|infested_)+/g,
      "",
    )
    .replace(/_(?:slab|stairs|wall)$/, "");
}
export function placementProfile(surface) {
  const material = placementMaterial(surface);
  if (cache.has(material)) return cache.get(material);
  let family =
    material === "time_machine" || material === "circuit_block"
      ? "machine"
      : /^(wood|bark|stone|sand|gravel|snow|ice|glass)$/.test(material)
        ? material
        : /iron|gold|copper|netherite|hellfire|chrome|scrap_heap/.test(material)
          ? "metal"
          : /amethyst|diamond|emerald|lapis|crystal|quartz|prismarine/.test(
                material,
              )
            ? "crystal"
            : /brick|terracotta|ceramic/.test(material)
              ? "ceramic"
              : material === "wool"
                ? "cloth"
                : material === "foliage" || material === "grass"
                  ? "foliage"
                  : /soil|clay|powder|ash/.test(material)
                    ? "soil"
                    : /water|lava/.test(material)
                      ? "water"
                      : /honey|slime|sponge|mushroom/.test(material)
                        ? "soft"
                        : "stone";
  // Metadata catches less common flowers/crops and mixed workstations without
  // making them sound like a mineral just because their name is unfamiliar.
  if (family === "stone") {
    const b = typeof surface === "object" ? surface : BLOCKS[typeof surface === "number" ? surface : B[surface]];
    if (b?.plant || /hay_bale|leaf_litter|petals|wart|nylium|cactus|sea_pickle|chorus_plant|carrots|potatoes/.test(material)) family = "foliage";
    else if (/torch|note_block|smoker/.test(material) || b?.tool === "axe") family = "wood";
    else if (/enchanting_table|smithing_table|stonecutter/.test(material)) family = "machine";
    else if (/glass|glowstone/.test(material)) family = "glass";
    else if (/heavy_core|spawner/.test(material)) family = "metal";
    else if (/turtle_egg|end_rod|purpur/.test(material)) family = "ceramic";
    else if (/cobweb/.test(material)) family = "cloth";
    else if (/melon|pumpkin|tnt|froglight|shroomlight|resin/.test(material)) family = "soft";
    else if (/podzol|mycelium/.test(material)) family = "soil";
  }
  const seed = hash(material),
    p = presets[family],
    j = (seed % 997) / 997;
  const profile = Object.freeze({
    material,
    family,
    seed,
    pitch: p[0] * (0.86 + j * 0.28),
    body: p[1],
    grain: p[2],
    cutoff: p[3],
    decay: p[4] * (0.9 + ((seed >>> 8) % 101) / 500),
    duration: family === "crystal" || family === "glass" ? 0.36 : 0.28,
    mode: 1.45 + ((seed >>> 12) % 90) / 100,
    settle: 0.018 + ((seed >>> 5) % 23) / 1000,
  });
  cache.set(material, profile);
  return profile;
}
export function placementSamples(surface, rate, variant = 0) {
  const p = placementProfile(surface),
    data = new Float32Array(Math.ceil(p.duration * rate));
  let seed = p.seed + (variant + 1) * 7919,
    grain = 0,
    bass = 0,
    dc = 0;
  const lp =
      1 - Math.exp((-2 * Math.PI * Math.min(p.cutoff, rate * 0.35)) / rate),
    lo = 1 - Math.exp((-2 * Math.PI * 230) / rate),
    hp = 1 - Math.exp((-2 * Math.PI * 55) / rate);
  const pitch = p.pitch * (0.97 + variant * 0.018);
  let peak = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    const noise = (seed >>> 0) / 2147483648 - 1;
    grain += lp * (noise - grain);
    bass += lo * (noise - bass);
    const attack = Math.sin((Math.min(1, t / 0.0035) * Math.PI) / 2) ** 2,
      release =
        Math.sin(
          (Math.min(1, (data.length - 1 - i) / (rate * 0.035)) * Math.PI) / 2,
        ) ** 2;
    const contact = Math.exp(-t * p.decay),
      snap = Math.exp(-t * 145);
    // Resonant contacts have inharmonic modes and a tiny settling contact, rather
    // than a quantized buzz or a long filtered sine note.
    const modes =
      Math.sin(t * pitch * 2 * Math.PI) * Math.exp(-t * 38) +
      Math.sin(t * pitch * p.mode * 2 * Math.PI) * 0.38 * Math.exp(-t * 54) +
      Math.sin(t * pitch * 3.17 * 2 * Math.PI) * 0.17 * Math.exp(-t * 72);
    const age = t - p.settle,
      settle = age > 0 ? Math.min(1, age / 0.004) * Math.exp(-age * 85) : 0;
    const v =
      (modes * p.body +
        (grain - bass * 0.3) *
          p.grain *
          (contact * 0.68 + snap * 0.65 + settle * 0.18) +
        bass * 0.28 * contact) *
      attack *
      release;
    dc += hp * (v - dc);
    data[i] = (v - dc) * release * 0.92;
    peak = Math.max(peak, Math.abs(data[i]));
  }
  const scale = peak > 0.78 ? 0.78 / peak : 1;
  for (let i = 0; i < data.length; i++) data[i] *= scale;
  return data;
}
export function placementBuffers(context, bank, surface) {
  const p = placementProfile(surface),
    key = "block-place:" + p.material;
  if (!bank[key])
    bank[key] = Array.from({ length: 4 }, (_, v) => {
      const data = placementSamples(p.material, context.sampleRate, v),
        b = context.createBuffer(1, data.length, context.sampleRate);
      b.getChannelData(0).set(data);
      return b;
    });
  return key;
}
