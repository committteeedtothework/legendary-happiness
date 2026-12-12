import { POTIONS, brewingIngredient, brewingBottle, brewResult } from "./brewing-data.js";
import { makeStack } from "./data.js";
import { effect, awardAquatic } from "./aquatic.js";
import { playWorldSound } from "./spatial-audio.js";
import { recordAchievement } from "./achievements.js";

export function drinkPotion(g, id) {
  const p = POTIONS.get(id);
  if (!p && id !== "awkward_potion" && id !== "water_bottle") return false;
  if (p) {
    if (p.effect === "instant_health") g.player.health = Math.min(20,g.player.health + 4 * p.level);
    else if (p.effect === "instant_damage") g.damage(6 * p.level,"a potion of harming");
    else {
      effect(g.player,p.effect,p.duration,p.level);
      if (p.family === "turtle_master") effect(g.player,"slowness",p.duration,p.variant === "strong" ? 6 : 4);
    }
  }
  if (g.mode !== "creative") g.inventory.slots[g.inventory.selected] = makeStack("glass_bottle");
  g.renderer?.action?.("eat");
  g.audio?.tone?.("bucket");
  g.ui?.updateHotbar?.();
  g.ui?.updateHUD?.();
  if (p) recordAchievement(g,"drink-potion",{item:id,key:p.variant});
  if (p?.family === "turtle_master") awardAquatic(g,"turtle_master","Turtle Master · slow and steadfast");
  return true;
}
export function tickBrewingStand(g,c,x,y,z) {
  if (!(c.fuel > 0) && c.slots[4]?.id === "blaze_powder") {
    if (--c.slots[4].count <= 0) c.slots[4] = null;
    c.fuel = 20;
  }
  const ingredient = c.slots[3]?.id;
  const input = c.slots.slice(0,3).map(s => s?.id || null);
  const next = input.map(id => brewResult(id,ingredient));
  if (!c.fuel || next.every(id => !id)) {
    c.progress = 0;
    c.brewIngredient = null;
    c.brewInputs = null;
    return;
  }
  if (c.brewIngredient !== ingredient ||
      c.brewInputs && input.some((id,i) => id !== c.brewInputs[i])) c.progress = 0;
  c.brewIngredient = ingredient;
  c.brewInputs = input;
  if (++c.progress < 400) return;
  for (const [i,id] of next.entries())
    if (id) c.slots[i] = makeStack(id);
  if (--c.slots[3].count <= 0) c.slots[3] = null;
  c.fuel--;
  c.progress = 0;
  playWorldSound(g,"smelt",{x,y,z});
}
export function brewingSlotAccepts(index,stack) {
  if (!stack) return true;
  if (index < 3) return brewingBottle(stack.id);
  if (index === 3) return brewingIngredient(stack.id);
  return index === 4 && stack.id === "blaze_powder";
}
export function potionBlocksDamage(p,cause,force) {
  return !force && p.effects?.fire_resistance?.ticks > 0 && /^(fire|lava|a campfire|hot magma)$/.test(cause);
}
