import { B, BLOCKS, ITEMS, MAX_Y, SMELTS, makeStack } from "./data.js";
import { compostChance, CROP_TRADES } from "./farm-data.js";
import { isWater, peek } from "./block-dynamics.js";
import { playWorldSound } from "./spatial-audio.js";
import { recordAchievement } from "./achievements.js";
import { hash } from "./random.js";
import { buildBlockLight } from "./block-light.js";
import { precipitation } from "./weather.js";

const sides = [[0,-1], [1,0], [0,1], [-1,0]];
const soil = new Set([B.dirt, B.grass, B.podzol, B.coarse_dirt, B.rooted_dirt, B.moss]);
const tilled = new Set([B.farmland, B.farmland_moist]);
export const isFarmland = id => tilled.has(id);
let growingBlock;
export function isFarmGrowthCell(id) {
  growingBlock ||= Uint8Array.from(BLOCKS,(b,i) =>
    isFarmland(i) || i === B.crop || i === B.bamboo ||
    !!(b.crop || b.sapling || b.cocoaAge !== undefined));
  return growingBlock[id] === 1;
}
export const cellKey = (x,y,z) => `${x},${y},${z}`;
const isLoaded = (w,x,z) => w.chunks.has(`${Math.floor(x / 16)},${Math.floor(z / 16)}`);

export function hydratedSoil(w, x, y, z) {
  for (let dz = -4; dz <= 4; dz++)
    for (let dx = -4; dx <= 4; dx++)
      if (isWater(peek(w, x + dx, y, z + dz)) || isWater(peek(w, x + dx, y + 1, z + dz)))
        return true;
  return !!(w.weather?.intensity > 0.5 && w.weather.kind !== "clear" &&
    w.skyHeight(x,z) <= y && precipitation(w.terrain(x,z).biome,y) === "rain");
}
export function queueFarmDrop(w,id,count,x,y,z) {
  w.dynamicDrops.push({ id, count, x: x + 0.5, y: y + 0.3, z: z + 0.5 });
}
export function cropHarvest(b, random, fortune = 0) {
  const {age, food, item} = b.crop;
  if (age < 3) return [[item, 1]];
  if (!food) return [[item, 1 + Math.floor(random() * 3)]];
  if (food === "sweet_berries") return [[food, 2 + Math.floor(random() * 2)]];
  if (food === "beetroot") return [[food, 1], [item, 1 + Math.floor(random() * (3 + fortune))]];
  const drops = [[food, 2 + Math.floor(random() * (4 + fortune))]];
  if (food === "potato" && random() < 0.02) drops.push(["poisonous_potato",1]);
  return drops;
}
const berry = b => b?.crop?.food === "sweet_berries";
const growsOn = id => isFarmland(id) || soil.has(id);
const jungleWood = key => /^(stripped_)?jungle_(log|wood)$/.test(key || "");

export function supportedFarmCell(w,x,y,z,id) {
  const b = BLOCKS[id], below = peek(w,x,y-1,z);
  if (id === B.crop) return isFarmland(below);
  if (b?.crop) return berry(b) ? growsOn(below) : isFarmland(below);
  if (id === B.bamboo) return below === B.bamboo || growsOn(below) || below === B.sand || below === B.gravel;
  if (b?.cocoaAge !== undefined) {
    const [dx,dz] = sides[b.state.facing];
    return !isLoaded(w,x+dx,z+dz) || jungleWood(BLOCKS[peek(w,x+dx,y,z+dz)]?.key);
  }
  return true;
}
export function dropUnsupportedFarmCell(w,x,y,z,id) {
  if (supportedFarmCell(w,x,y,z,id)) return false;
  const b = BLOCKS[id], legacyAge = w.cropTicks[cellKey(x,y,z)]?.age;
  if (!w.set(x,y,z,B.air)) return false;
  const drops = b.crop ? cropHarvest(b, Math.random) :
    id === B.crop ? (legacyAge >= 7 ? [["seeds",1],["wheat",1]] : [["seeds",1]]) :
    [[b.drop, b.cocoaAge === 2 ? 3 : 1]];
  delete w.cropTicks[cellKey(x,y,z)];
  for (const [item,count] of drops) queueFarmDrop(w,item,count,x,y,z);
  return true;
}

export function advanceFarmCell(w,x,y,z,id) {
  const b = BLOCKS[id], below = peek(w,x,y-1,z);
  if (dropUnsupportedFarmCell(w,x,y,z,id)) return;
  if (isFarmland(id)) {
    const top = peek(w,x,y+1,z);
    if (BLOCKS[top]?.solid) w.set(x,y,z,B.dirt);
    else if (hydratedSoil(w,x,y,z)) w.set(x,y,z,B.farmland_moist);
    else if (hash(x,w.tick,z,w.seedInt) < 0.25) {
      if (id === B.farmland_moist) w.set(x,y,z,B.farmland);
      else if (top !== B.crop && !BLOCKS[top]?.crop &&
        isLoaded(w,x-4,z-4) && isLoaded(w,x+4,z-4) &&
        isLoaded(w,x-4,z+4) && isLoaded(w,x+4,z+4))
        w.set(x,y,z,B.dirt);
    }
    return;
  }
  if (b.cocoaAge !== undefined) {
    if (b.cocoaAge < 2 && hash(x,w.tick+y,z,w.seedInt) < 0.4) w.set(x,y,z,id+4);
    return;
  }
  if (id === B.bamboo) {
    if (below !== B.bamboo) growBamboo(w,x,y,z);
    return;
  }
  if (id === B.crop || b.crop) {
    const exposed = w.skyHeight(x,z) <= y;
    if (!exposed && !hasCropLight(w,x,y,z)) return;
    const wet = berry(b) || below === B.farmland_moist || hydratedSoil(w,x,y-1,z);
    if (!wet && (id === B.crop || hash(x,w.tick+y,z,w.seedInt) >= 0.25)) return;
    if (id === B.crop) {
      const state = w.cropTicks[cellKey(x,y,z)] ||= { age: 0 };
      state.age = Math.min(7, state.age + 1);
    } else if (b.crop.age < 3) w.set(x,y,z,id+1);
    else if (b.crop.fruit) growFruit(w,x,y,z,b.crop.fruit);
  }
}
function hasCropLight(w,x,y,z) {
  const chunk = w.chunks.get(`${Math.floor(x/16)},${Math.floor(z/16)}`);
  if (!chunk) return false;
  // One light flood per chunk on each growth pass, independent of crop count.
  const cached = chunk.cropLight;
  if (cached?.tick !== w.tick)
    chunk.cropLight = {tick:w.tick,light:buildBlockLight(w,chunk)};
  return chunk.cropLight.light(x,y,z) >= 9;
}
function growFruit(w,x,y,z,fruit) {
  if (sides.some(([dx,dz]) => peek(w,x+dx,y,z+dz) === B[fruit])) return;
  const start = Math.floor(hash(x,y+w.tick,z,w.seedInt) * sides.length);
  for (let i = 0; i < sides.length; i++) {
    const [dx,dz] = sides[(i+start)%sides.length];
    if (peek(w,x+dx,y,z+dz) === B.air && growsOn(peek(w,x+dx,y-1,z+dz))) {
      w.set(x+dx,y,z+dz,B[fruit]);
      return;
    }
  }
}
function growBamboo(w,x,y,z,steps=1) {
  let root = y;
  while (y-root < 16 && peek(w,x,root-1,z) === B.bamboo) root--;
  let end = root;
  while (end-root < 16 && peek(w,x,end,z) === B.bamboo) end++;
  let placed = false;
  while (steps-- && end-root < 16 && end <= MAX_Y && peek(w,x,end,z) === B.air && w.skyHeight(x,z) <= end) {
    placed = w.set(x,end++,z,B.bamboo) || placed;
  }
  return placed;
}

export function trampleSoil(g,p,distance) {
  if (!g.world.chunks || distance < 0.5 || g.mode === "creative" || Math.random() >= distance - 0.5) return;
  const w = g.world, x = Math.floor(p.x), y = Math.floor(p.y-0.15), z = Math.floor(p.z);
  if (isFarmland(peek(w,x,y,z)) && w.set(x,y,z,B.dirt)) {
    dropUnsupportedFarmCell(w,x,y+1,z,peek(w,x,y+1,z));
    playWorldSound(g,"break",{x,y,z},"dirt");
  }
}
export function berryContact(w,body) {
  const x = Math.floor(body.x), y = Math.floor(body.y+0.15), z = Math.floor(body.z);
  const b = BLOCKS[w.chunks ? peek(w,x,y,z) : w.get(x,y,z)];
  return berry(b) && b.crop.age >= 1;
}
export function farmTrades(profession, trades) {
  if (profession === "farmer") return [...trades, ...CROP_TRADES];
  if (profession === "cleric" && ITEMS.ghast_tear) return [...trades,
    {input:"emerald",cost:4,output:"ghast_tear",count:1}];
  return trades;
}

function farmFeedback(g,t,sound="place",surface=BLOCKS[t.id]?.key) {
  g.renderer?.action?.("use");
  playWorldSound(g,sound,t,surface);
  g.ui?.updateHotbar?.();
}
export function useFarm(g, dropItem) {
  const {target:t,world:w,inventory:inv,player:p} = g;
  if (!t || w.dimension === "heaven") return false;
  const b = BLOCKS[t.id], held = inv.held?.id, creative = g.mode === "creative";
  const {x,y,z} = t, key = cellKey(x,y,z);
  const consume = () => { if (!creative) inv.consume(); };
  if (!p.crouching && b.compostLevel !== undefined) {
    const level = b.compostLevel, chance = compostChance(held);
    if (level === 8) {
      if (w.set(x,y,z,B.composter)) {
        recordAchievement(g,"compost");
        dropItem(g,makeStack("bone_meal"),x+0.5,y+0.9,z+0.5,0);
        farmFeedback(g,t,"break","dirt");
      }
      return true;
    }
    if (level >= 7 || !chance) return false;
    consume();
    if (level === 0 || Math.random() < chance) {
      w.set(x,y,z,B[`composter_${level + 1}`]);
      if (level === 6) w.containers[key] = { type:"farm_compost", slots:[], progress:0 };
    }
    farmFeedback(g,t,"place","dirt");
    return true;
  }
  if (!p.crouching && b.cakeBites !== undefined) {
    if (creative || p.food < 20) {
      w.set(x,y,z,b.cakeBites < 6 ? t.id+1 : B.air);
      p.food = Math.min(20,p.food+2);
      p.saturation = Math.min(p.food,p.saturation+0.4);
      g.renderer?.action?.("eat");
      g.audio?.tone?.("eat");
      g.ui?.updateHUD?.();
    }
    return true;
  }
  if (b.shape === "campfire" && !p.crouching)
    return useCampfire(g,t,held,consume);
  if (held === "bone_meal" && (t.id === B.bamboo || b.cocoaAge !== undefined)) {
    const grew = t.id === B.bamboo ? growBamboo(w,x,y,z,1+Math.floor(Math.random()*2)) :
      b.cocoaAge < 2 && w.set(x,y,z,t.id+4);
    if (grew) {
      consume();
      farmFeedback(g,t,"place","grass");
    }
    return true;
  }
  if (!p.crouching && held !== "bone_meal" && berry(b) && b.crop.age >= 2) {
    if (w.set(x,y,z,b.crop.base+1)) {
      recordAchievement(g,"farm-harvest",{item:"sweet_berries"});
      const count = b.crop.age - 1 + Math.floor(Math.random()*2);
      dropItem(g,makeStack("sweet_berries",count),x+0.5,y+0.4,z+0.5,0);
      farmFeedback(g,t,"break","grass");
    }
    return true;
  }
  if (held === "cocoa_beans" && !t.normal.y && jungleWood(b.key)) {
    const facing = sides.findIndex(([dx,dz]) => dx === -t.normal.x && dz === -t.normal.z);
    const px = x + t.normal.x, pz = z + t.normal.z;
    if (facing >= 0 && w.get(px,y,pz) === B.air && w.set(px,y,pz,B[`cocoa_0_${facing}`])) {
      consume();
      recordAchievement(g,"plant");
      farmFeedback(g,t,"place","grass");
    }
    return true;
  }
  return false;
}
function useCampfire(g,t,held,consume) {
  const w = g.world, {x,y,z} = t, key = cellKey(x,y,z);
  const id = t.id;
  if ((held === "flint_and_steel" && id === B.campfire_unlit) || (ITEMS[held]?.tool === "shovel" && id === B.campfire)) {
    w.set(x,y,z,id === B.campfire ? B.campfire_unlit : B.campfire);
    if (g.mode !== "creative") g.inventory.damageTool();
    farmFeedback(g,t,"place","charcoal");
    return true;
  }
  if (id !== B.campfire || (!ITEMS[held]?.food && held !== "kelp") || !ITEMS[SMELTS[held]]?.food) return false;
  const c = w.containers[key] ||= { type:"farm_campfire", slots:[null,null,null,null], timings:[0,0,0,0] };
  const index = c.slots.indexOf(null);
  if (index < 0) {
    g.ui?.toast?.("All four cooking spots are occupied.");
    return true;
  }
  c.slots[index] = makeStack(held);
  c.timings[index] = 0;
  consume();
  farmFeedback(g,t,"place",held);
  return true;
}
export function tickFarmStation(g,c,key,x,y,z,dropItem) {
  if (c.type !== "farm_campfire" && c.type !== "farm_compost") return false;
  const w = g.world;
  if (!isLoaded(w,x,z)) return true;
  const id = peek(w,x,y,z);
  if (c.type === "farm_compost") {
    if (id !== B.composter_7 || ++c.progress >= 20) {
      if (id === B.composter_7) {
        w.set(x,y,z,B.composter_8);
        playWorldSound(g,"place",{x,y,z},"dirt");
      }
      delete w.containers[key];
    }
    return true;
  }
  if (id !== B.campfire) return true;
  for (const [index,stack] of c.slots.entries()) {
    if (!stack || ++c.timings[index] < 600) continue;
    const result = SMELTS[stack.id];
    dropItem(g,makeStack(result || stack.id),x+0.5,y+0.5,z+0.5,0);
    c.slots[index] = null;
    playWorldSound(g,"smelt",{x,y,z});
  }
  if (c.slots.every(s => !s)) delete w.containers[key];
  return true;
}
