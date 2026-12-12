const brews = [
  ["swiftness","Swiftness","sugar","#6eb9ec","speed",3600,9600,1800],
  ["strength","Strength","blaze_powder","#ba4334","strength",3600,9600,1800],
  ["weakness","Weakness","fermented_spider_eye","#6c6653","weakness",1800,4800],
  ["slowness","Slowness",null,"#747e91","slowness",1800,4800,400,4],
  ["poison","Poison","spider_eye","#7caa43","poison",900,1800,432],
  ["regeneration","Regeneration","ghast_tear","#cc4c8c","regeneration",900,1800,440],
  ["healing","Healing","glistering_melon_slice","#ea5165","instant_health",0,0,1],
  ["harming","Harming",null,"#75484b","instant_damage",0,0,1],
  ["fire_resistance","Fire Resistance","magma_cream","#dfa840","fire_resistance",3600,9600],
  ["water_breathing","Water Breathing","pufferfish","#4389ad","water_breathing",3600,9600],
  ["night_vision","Night Vision","golden_carrot","#7e8ae4","night_vision",3600,9600],
  ["leaping","Leaping","rabbit_foot","#63b47b","jump_boost",3600,9600,1800],
  ["turtle_master","Turtle Master","turtle_shell","#789b68","resistance",400,800,400,4],
];
export const POTIONS = new Map();
const awkward = new Map();
const ingredients = new Set(["nether_wart","redstone","glowstone_dust","fermented_spider_eye"]);
const potionKey = (family, variant = "regular") =>
  (variant === "regular" ? "" : variant+"_")+family+"_potion";
for (const [family,name,ingredient,color,effect,ticks,extended,strong,power=2] of brews) {
  if (ingredient) {
    ingredients.add(ingredient);
    if (family !== "weakness") awkward.set(ingredient,potionKey(family));
  }
  for (const [variant,duration,level] of [["regular",ticks,1],["long",extended,1],["strong",strong,power]]) {
    if (variant !== "regular" && !duration) continue;
    POTIONS.set(potionKey(family,variant), { family, name, variant, color, effect, duration,
      level: family === "turtle_master" && variant !== "strong" ? 3 : level });
  }
}
export const brewingIngredient = id => ingredients.has(id);
export const brewingBottle = id => id === "water_bottle" || id === "awkward_potion" || POTIONS.has(id);
export function brewResult(bottle,ingredient) {
  if (bottle === "water_bottle") {
    if (ingredient === "nether_wart") return "awkward_potion";
    if (ingredient === "fermented_spider_eye") return "weakness_potion";
    return null;
  }
  if (bottle === "awkward_potion") return awkward.get(ingredient) || null;
  const p = POTIONS.get(bottle);
  if (!p) return null;
  if (p.variant === "regular") {
    const variant = ingredient === "redstone" ? "long" : ingredient === "glowstone_dust" ? "strong" : null;
    if (variant && POTIONS.has(potionKey(p.family,variant))) return potionKey(p.family,variant);
  }
  if (ingredient !== "fermented_spider_eye") return null;
  const corruption = {swiftness:"slowness",leaping:"slowness",healing:"harming",poison:"harming"};
  const family = corruption[p.family];
  if (!family) return null;
  const result = potionKey(family,p.variant);
  return POTIONS.has(result) ? result : potionKey(family);
}

export function appendBrewingContent({ITEMS, CREATIVE_ITEMS, shaped, shapeless}) {
  function add(id,name,color,stack=64) {
    if (ITEMS[id]) return;
    ITEMS[id] = {id,name,color,stack,brewArt:true};
    CREATIVE_ITEMS.push(id);
  }
  add("fermented_spider_eye","Fermented Spider Eye","#8d635c");
  add("glistering_melon_slice","Glistering Melon Slice","#eeae56");
  add("rabbit_foot","Rabbit’s Foot","#bb8c5b");
  // Nether-themed materials retain their existing sources. Clerics also stock ghast tears.
  shapeless("fermented_spider_eye","fermented_spider_eye",1,["spider_eye","brown_mushroom","sugar"]);
  shaped("glistering_melon_slice","glistering_melon_slice",1,["NNN","NMN","NNN"],{N:"gold_nugget",M:"melon_slice"});
  for (const [id,p] of POTIONS) {
    const name = `Potion of ${p.name}${p.variant === "long" ? " (Extended)" : p.variant === "strong" ? " (Strong)" : ""}`;
    add(id,name,p.color,1);
  }
}
