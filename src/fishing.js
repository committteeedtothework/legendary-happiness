import { B, BLOCKS, ITEMS } from "./data.js";
import { fluidHeight, isWater, peek } from "./block-dynamics.js";
import { enchantLevel } from "./equipment.js";
import { playerEye } from "./player-body.js";
import { playWorldSound } from "./spatial-audio.js";

export function isOpenFishingWater(world,x,y,z) {
  for (let dy = -1; dy <= 2; dy++)
    for (let dz = -2; dz <= 2; dz++)
      for (let dx = -2; dx <= 2; dx++) {
        const id = peek(world,x+dx,y+dy,z+dz);
        if (dy > 0 ? id !== B.air : !(id === B.water || BLOCKS[id]?.aquaticWater)) return false;
      }
  return true;
}
const fish = [["cod",60],["salmon",25],["tropical_fish",2],["pufferfish",13]];
const treasure = [["nautilus_shell",1],["bow",1],["fishing_rod",1],["name_tag",1],["saddle",1]];
const junk = [["bowl",10],["leather_boots",10],["leather",10],["rotten_flesh",10],["stick",5],
  ["string",5],["water_bottle",10],["bone",10],["ink_sac",1],["tripwire_hook",10]];
function weightedItem(entries,random) {
  const pool = entries.filter(([id]) => ITEMS[id]);
  let n = random() * pool.reduce((total,[,weight]) => total+weight,0);
  for (const [id,weight] of pool) {
    n -= weight;
    if (n < 0) return id;
  }
  return pool.at(-1)?.[0];
}
export function fishingCatch(open,luck,random=Math.random) {
  const treasureWeight = 5+luck*2, junkWeight = 10-luck*2, fishWeight = 85-luck;
  const roll = random() * (fishWeight+junkWeight+(open ? treasureWeight : 0));
  return roll < fishWeight ? ["fish",weightedItem(fish,random)] :
    roll < fishWeight+junkWeight ? ["junk",weightedItem(junk,random)] :
    ["treasure",weightedItem(treasure,random)];
}

export function fishingWaterCell(world,f) {
  const id = peek(world,Math.floor(f.x),f.waterY,Math.floor(f.z));
  return isWater(id) || BLOCKS[id]?.aquaticWater ? id : null;
}
const biteDelay = (g,rod) => Math.max(40,
  100+Math.floor(Math.random()*501)-enchantLevel(rod,"lure")*100);

export function castFishing(g) {
  const {player:p,world,inventory:inv} = g;
  const start = [p.x,p.y+playerEye(p)-0.18,p.z];
  const c = Math.cos(p.pitch), dx = -Math.sin(p.yaw)*c, dz = -Math.cos(p.yaw)*c;
  const direction = {x:dx,y:Math.sin(p.pitch),z:dz};
  const hit = world.raycast({x:start[0],y:start[1],z:start[2]}, direction, 24, false, true);
  if (!hit || !isWater(hit.id)) return false;
  // Use the top surface of the struck column. The cast cannot resolve through a roof.
  let waterY = hit.y;
  while (isWater(peek(world,hit.x,waterY+1,hit.z))) waterY++;
  if (peek(world,hit.x,waterY+1,hit.z) !== B.air) return false;
  const wet = peek(world,hit.x,waterY,hit.z);
  const x = hit.x+0.5, z = hit.z+0.5, y = waterY+fluidHeight(wet);
  const length = Math.hypot(x-start[0],y-start[1],z-start[2]);
  const castTick = g.tickCount, landed = castTick+Math.max(3,Math.round(length*0.75));
  p.fishing = { x,y,z, waterY, start, castTick, landed, bite:landed+biteDelay(g,inv.held),
    open:isOpenFishingWater(world,hit.x,waterY,hit.z), slot:inv.selected, offhand:!!g.usingOffhand };
  return true;
}
export function activeFishingRod(g,f) {
  const inv = g.inventory;
  const rod = f.offhand ? inv.offhand?.[0] : inv.held;
  return rod?.id === "fishing_rod" && (f.offhand || inv.selected === f.slot) ? rod : null;
}
export function tickFishing(g) {
  const p = g.player, f = p.fishing;
  if (!f) return;
  const rod = activeFishingRod(g,f);
  const validWater = fishingWaterCell(g.world,f);
  if (!rod || !validWater || p.health <= 0 || p.multiplayerAway ||
      Math.hypot(p.x-f.x,p.y-f.y,p.z-f.z)>32) {
    delete p.fishing;
    return;
  }
  const tick = g.tickCount;
  f.y = f.waterY + (fluidHeight(validWater) || 8/9);
  if (tick === f.landed || tick === f.bite)
    playWorldSound(g,"swim",f,"water");
  if (tick === f.bite) g.ui?.toast?.("A bite! Reel in now.",2000);
  if (tick % 10 === 0 && f.open)
    f.open = isOpenFishingWater(g.world,Math.floor(f.x),f.waterY,Math.floor(f.z));
  if (tick >= f.bite+40) f.bite = tick+biteDelay(g,rod);
}

export function cleanFishingVisual(f) {
  if (!f || ![f.x,f.y,f.z,f.castTick,f.landed,f.bite].every(Number.isFinite) ||
    !Array.isArray(f.start) || f.start.length!==3 || !f.start.every(Number.isFinite)) return null;
  return {x:f.x,y:f.y,z:f.z,castTick:f.castTick,landed:f.landed,bite:f.bite,start:f.start,offhand:!!f.offhand};
}
