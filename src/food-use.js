import { ITEMS, makeStack } from "./data.js";
import { effect } from "./aquatic.js";
import { recordAchievement } from "./achievements.js";

const bowlFoods = new Set(["mushroom_stew","rabbit_stew","beetroot_soup","suspicious_stew"]);
const richFoods = new Set(["golden_apple","enchanted_golden_apple","honey_bottle"]);
const flowerEffects = {
  allium:["fire_resistance",80], blue_orchid:["saturation",7],
  cornflower:["jump_boost",120], dandelion:["saturation",7],
  lily_of_the_valley:["poison",240], oxeye_daisy:["regeneration",160],
  poppy:["night_vision",100], torchflower:["night_vision",100],
  wither_rose:["wither",160], azure_bluet:["blindness",160],
  pink_tulip:["weakness",180], red_tulip:["weakness",180],
  orange_tulip:["weakness",180], white_tulip:["weakness",180],
  closed_eyeblossom:["nausea",140], open_eyeblossom:["blindness",220],
};

export function stewFlower(recipe) {
  return recipe.result === "suspicious_stew" ? recipe.id.split("_from_").at(-1) : undefined;
}
function applyFood(p,stack) {
  if (stack.id === "rotten_flesh" && Math.random()<0.8) effect(p,"hunger",600);
  if (stack.id === "chicken" && Math.random()<0.3) effect(p,"hunger",600);
  if (stack.id === "poisonous_potato" && Math.random()<0.6) effect(p,"poison",100);
  if (stack.id === "spider_eye") effect(p,"poison",100);
  if (stack.id === "pufferfish") {
    effect(p,"poison",1200,2);
    effect(p,"nausea",300);
    effect(p,"hunger",300,3);
  }
  if (stack.id === "honey_bottle" && p.effects) delete p.effects.poison;
  if (stack.id === "golden_apple" || stack.id === "enchanted_golden_apple") {
    const enchanted = stack.id === "enchanted_golden_apple";
    effect(p,"regeneration",enchanted ? 400 : 100,2);
    effect(p,"absorption",2400,enchanted ? 4 : 1);
    p.absorption = enchanted ? 16 : 4;
    if (enchanted) {
      effect(p,"resistance",6000);
      effect(p,"fire_resistance",6000);
    }
  }
  if (stack.id === "suspicious_stew") {
    const [id,ticks] = flowerEffects[stack.stewFlower] || flowerEffects.poppy;
    if (id === "saturation") {
      p.food = Math.min(20,p.food+7);
      p.saturation = Math.min(p.food,p.saturation+14);
    } else effect(p,id,ticks);
  }
}
export function beginFood(g) {
  const stack = g.inventory.held;
  if (!ITEMS[stack?.id]?.food || !(g.player.food < 20 || richFoods.has(stack.id) || g.mode === "creative"))
    return false;
  const current = Object.hasOwn(g,"foodUse") ? g.foodUse : null;
  if (current) return true;
  const duration = stack.id === "dried_kelp" ? 16 : stack.id === "honey_bottle" ? 40 : 32;
  g.foodUse = { stack, index:g.inventory.selected, offhand:!!g.usingOffhand, start:g.tickCount, duration };
  g.renderer?.action?.("eat");
  g.audio?.tone?.("eat");
  return true;
}
export function tickFood(g,dropItem) {
  const work = Object.hasOwn(g,"foodUse") ? g.foodUse : null;
  if (!work) return;
  const inv = g.inventory, p = g.player;
  const index = work.offhand ? 0 : work.index;
  const slots = work.offhand ? inv.offhand : inv.slots;
  if (slots[index] !== work.stack || (!work.offhand && work.index !== inv.selected) ||
      p.health <= 0 || p.multiplayerAway || g.running === false) {
    g.foodUse = null;
    return;
  }
  const elapsed = g.tickCount-work.start;
  if (elapsed > 0 && elapsed < work.duration && elapsed%8 === 0) g.audio?.tone?.("eat");
  if (elapsed < work.duration) return;
  g.foodUse = null;
  const stack = work.stack, item = ITEMS[stack.id];
  if (g.mode !== "creative") {
    const remainder = stack.id === "honey_bottle" ? "glass_bottle" : bowlFoods.has(stack.id) ? "bowl" : null;
    if (--stack.count <= 0) slots[index] = null;
    if (remainder) {
      if (!slots[index]) slots[index] = makeStack(remainder);
      else if (inv.add(makeStack(remainder))) dropItem(g,makeStack(remainder),p.x,p.y+0.4,p.z,10);
    }
  }
  p.food = Math.min(20,p.food+item.food);
  p.saturation = Math.min(p.food,p.saturation+item.saturation);
  applyFood(p,stack);
  recordAchievement(g,"eat-food",{item:stack.id});
  g.ui?.updateHotbar?.();
  g.ui?.updateHUD?.();
}
export function absorbDamage(p,amount,force) {
  if (!p.effects?.absorption || force || !p.absorption) return amount;
  const taken = Math.min(amount,p.absorption);
  p.absorption -= taken;
  return amount-taken;
}
