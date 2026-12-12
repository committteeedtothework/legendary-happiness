import { B, BLOCKS, ITEMS, FUELS, SMELTS, makeStack } from "./data.js";
import { peek } from "./block-dynamics.js";
import { doorAt, setDoorOpen } from "./doors.js";
import { compatible } from "./inventory.js";
import { recordAchievement } from "./achievements.js";
import { playWorldSound } from "./spatial-audio.js";
import { compostChance } from "./farm-data.js";

const horizontal = [[0,0,-1],[1,0,0],[0,0,1],[-1,0,0]];
const faces = [[0,-1,0], ...horizontal,[0,1,0]];
const key = (x,y,z) => `${x},${y},${z}`;
const loaded = (w,x,z) => w.chunks.has(`${Math.floor(x/16)},${Math.floor(z/16)}`);
function signal(id,wires=true) {
  const block = BLOCKS[id];
  return block?.switchPowered ? 15 : wires ? block?.signal || 0 : 0;
}
const oakDoor = b => !!b?.door && (b.door.base ?? B.oak_door) === B.oak_door;
function isCircuit(id) {
  const b = BLOCKS[id];
  return b?.automation || oakDoor(b);
}
export function scheduleCircuitNeighbors(w,x,y,z,old,id) {
  if (id === B.stone_pressure_plate || id === B.stone_pressure_plate_on) w.hasPressurePlates = true;
  if (!isCircuit(old) && !isCircuit(id)) return;
  const queue = w.circuitQueue ||= new Map();
  enqueueCircuit(w,queue,x,y,z);
  for (const [dx,dy,dz] of faces)
    enqueueCircuit(w,queue,x+dx,y+dy,z+dz);
}
function enqueueCircuit(w,queue,x,y,z) {
  const id = peek(w,x,y,z);
  // Levers and hoppers read adjacent ordinary conductor changes without adding wires to unrelated cells.
  if (isCircuit(id)) queue.set(key(x,y,z),[x,y,z]);
}
export function registerCircuitChunk(w,c) {
  const found = c.automationCells || [];
  for (const [x,y,z] of found) {
    const id = peek(w,x,y,z);
    if (id === B.stone_pressure_plate_on) {
      (w.checkPlates ||= new Map()).set(key(x,y,z),[x,y,z]);
    }
    scheduleCircuitNeighbors(w,x,y,z,undefined,id);
  }
}
function adjacentPower(w,x,y,z) {
  return faces.some(([dx,dy,dz]) => signal(peek(w,x+dx,y+dy,z+dz)) > 0);
}
function stillSupported(w,x,y,z) {
  const below = BLOCKS[peek(w,x,y-1,z)];
  return below?.solid && (below.shape === "cube" || !below.shape || below.state?.half === "double");
}
export function tickPressurePlates(w,people) {
  const wasPressed = w.checkPlates ||= new Map();
  const pressed = new Map();
  for (const body of people) {
    if (body.multiplayerAway || body.health <= 0 || body.hp <= 0) continue;
    const x=Math.floor(body.x),y=Math.floor(body.y+0.05),z=Math.floor(body.z);
    if (body.y-y>0.25 || body.y<y-0.03) continue;
    const id = peek(w,x,y,z);
    if (id !== B.stone_pressure_plate && id !== B.stone_pressure_plate_on) continue;
    pressed.set(key(x,y,z),[x,y,z]);
    if (id === B.stone_pressure_plate) w.set(x,y,z,B.stone_pressure_plate_on);
  }
  for (const [pos,[x,y,z]] of wasPressed)
    if (!pressed.has(pos) && peek(w,x,y,z) === B.stone_pressure_plate_on)
      w.set(x,y,z,B.stone_pressure_plate);
  w.checkPlates = pressed;
}
export function tickCircuitTimer(g,c,x,y,z,pos) {
  if (c.type !== "circuit_button") return false;
  const w = g.world;
  if (!loaded(w,x,z)) return true;
  const id = peek(w,x,y,z);
  if (id !== B.stone_button_on || --c.ticks <= 0) {
    if (id === B.stone_button_on) {
      w.set(x,y,z,B.stone_button);
      playWorldSound(g,"door-close",{x,y,z});
    }
    delete w.containers[pos];
  }
  return true;
}
export function tickCircuits(w,center,radius,people=[],onLit) {
  const queue = w.circuitQueue;
  if (!queue?.size) return;
  let budget = 512;
  const defer = [];
  for (const [pos,[x,y,z]] of queue) {
    if (!budget--) break;
    queue.delete(pos);
    if (!loaded(w,x,z)) continue;
    if (center && Math.hypot(x-center.x,z-center.z)>radius) {
      defer.push([pos,[x,y,z]]);
      continue;
    }
    const id = peek(w,x,y,z), b = BLOCKS[id];
    if (!b) continue;
    if (b.signal !== undefined || b.switchPowered !== undefined) {
      if (!stillSupported(w,x,y,z)) {
        w.set(x,y,z,B.air);
        w.dynamicDrops.push({id:b.drop,x:x+0.5,y:y+0.3,z:z+0.5});
      } else if (b.signal !== undefined) {
        const direct = faces.some(([dx,dy,dz]) => signal(peek(w,x+dx,y+dy,z+dz),false)>0);
        const s = direct ? 15 : Math.max(0,...horizontal.map(([dx,dy,dz]) =>
          (BLOCKS[peek(w,x+dx,y+dy,z+dz)]?.signal ?? 0)-1));
        if (s !== b.signal) w.set(x,y,z,s ? B[`redstone_wire_${s}`] : B.redstone_wire);
      }
    } else if (b.signalLamp) {
      const next = adjacentPower(w,x,y,z) ? B.redstone_lamp_on : B.redstone_lamp;
      if (next !== id && w.set(x,y,z,next) && next === B.redstone_lamp_on) onLit?.(x,y,z);
    } else if (oakDoor(b)) {
      const door = doorAt(w,x,y,z);
      if (!door) continue;
      const power = adjacentPower(w,x,door.y,z) || adjacentPower(w,x,door.y+1,z);
      const powered = w.poweredDoors ||= new Set();
      const k = key(x,door.y,z);
      if (power === powered.has(k)) continue;
      if (door.open === power || setDoorOpen(w,x,door.y,z,power,people)) {
        const chunk = w.chunks.get(`${Math.floor(x/16)},${Math.floor(z/16)}`);
        if (power && chunk) (chunk.poweredDoors ||= new Set()).add(k);
        else chunk?.poweredDoors?.delete(k);
        if (power) powered.add(k);
        else powered.delete(k);
      } else defer.push([pos,[x,y,z]]);
    }
  }
  for (const [pos,cell] of defer) queue.set(pos,cell);
}

export function useAutomation(g) {
  const t = g.target;
  if (!t) return false;
  const w = g.world, b = BLOCKS[t.id], held = g.inventory.held?.id;
  if (!g.player.crouching && ["lever","button"].includes(b.shape)) {
    if (b.shape === "button" && b.switchPowered) return true;
    const button = b.shape === "button", next = button ? B.stone_button_on : b.switchPowered ? B.lever : B.lever_on;
    w.set(t.x,t.y,t.z,next);
    if (button) w.containers[key(t.x,t.y,t.z)] = {type:"circuit_button",slots:[],ticks:20};
    if (!b.switchPowered) tickCircuits(w,t,20,[g.player,...g.entities,...(g.multiplayer?.occupants?.() || [])],
      () => recordAchievement(g,"light-circuit"));
    g.renderer?.action?.("use");
    playWorldSound(g,"door-open",t);
    return true;
  }
  if (!g.player.crouching && b.shape === "hopper") {
    const c = hopperAt(w,t.x,t.y,t.z);
    g.openInventory("chest",c,t);
    playWorldSound(g,"open",t);
    return true;
  }
  const hopper = held === "hopper", wire = held === "redstone";
  const control = ["lever","stone_button","stone_pressure_plate"].includes(held);
  if (!hopper && !wire && !control) return false;
  const x = t.x+t.normal.x, y = t.y+t.normal.y, z = t.z+t.normal.z;
  const old = w.get(x,y,z);
  if (old !== B.air && old !== B.fire && !BLOCKS[old]?.fluid) return true;
  if (!hopper && (t.normal.y !== 1 || !stillSupported(w,x,y,z))) return true;
  const facing = hopper && t.normal.y === 0 ? horizontal.findIndex(([dx,,dz]) => -dx===t.normal.x && -dz===t.normal.z)+1 : 0;
  const id = hopper ? B.hopper + facing :
    wire ? B.redstone_wire : B[held];
  if (hopper && [g.player,...(g.multiplayer?.occupants() || [])].some(p =>
    Math.abs(p.x-x-0.5)<0.8 && Math.abs(p.z-z-0.5)<0.8 && p.y<y+1 && p.y+1.8>y)) return true;
  if (w.set(x,y,z,id)) {
    if (hopper) hopperAt(w,x,y,z);
    if (g.mode !== "creative") g.inventory.consume();
    recordAchievement(g,"place",{item:held});
    g.renderer?.action?.("place");
    playWorldSound(g,"place",{x,y,z},held);
    g.ui?.updateHotbar?.();
  }
  return true;
}
function hopperAt(w,x,y,z) {
  return w.containers[key(x,y,z)] ||= {type:"hopper",station:"hopper",slots:Array(5).fill(null),cooldown:0};
}
function storageAt(w,x,y,z) {
  if (!loaded(w,x,z)) return null;
  const block = BLOCKS[peek(w,x,y,z)];
  if (!block) return null;
  if (block.shape === "hopper") return hopperAt(w,x,y,z);
  const type = block.key === "chest" || block.station === "barrel" ? "chest" :
    block.key === "furnace" || ["smoker","blast_furnace"].includes(block.station) ? "furnace" : null;
  if (!type) return null;
  return w.containers[key(x,y,z)] ||= {type,station:block.station,slots:Array(type === "chest" ? 27 : 3).fill(null),
    burn:0,progress:0,fuelMax:0,xp:0};
}
function insertSingle(container,stack,face) {
  if (!container || !stack || !ITEMS[stack.id]) return false;
  const slots = container.slots;
  let candidates = slots.map((_,i) => i);
  if (container.type === "furnace") {
    if (face === 0) {
      const result = SMELTS[stack.id];
      if (!result || (container.station === "smoker" && !ITEMS[result]?.food) ||
        (container.station === "blast_furnace" && !/^(raw_|.*_ore$)/.test(stack.id))) return false;
      candidates = [0];
    } else {
      if (!FUELS[stack.id]) return false;
      candidates = [1];
    }
  }
  for (const i of candidates) {
    const target = slots[i];
    if (target && (!compatible(target,stack) || target.count >= ITEMS[stack.id].stack)) continue;
    if (target) target.count++;
    else slots[i] = {...stack,count:1};
    return true;
  }
  return false;
}
function compostSingle(g,stack,x,y,z) {
  const w = g.world, level = BLOCKS[peek(w,x,y,z)]?.compostLevel, chance = compostChance(stack.id);
  if (level === undefined || level >= 7 || !chance) return false;
  if (!level || Math.random() < chance) {
    w.set(x,y,z,B[`composter_${level+1}`]);
    if (level === 6) w.containers[key(x,y,z)] = {type:"farm_compost",slots:[],progress:0};
    playWorldSound(g,"place",{x,y,z},"dirt");
  }
  return true;
}
function transferFirst(source,indices,accept) {
  for (const i of indices) {
    const stack = source[i];
    if (!stack || !accept(stack)) continue;
    if (--stack.count <= 0) source[i] = null;
    return true;
  }
  return false;
}
export function tickHopper(g,c,x,y,z) {
  if (c.type !== "hopper") return false;
  const w = g.world, b = BLOCKS[peek(w,x,y,z)];
  if (!loaded(w,x,z) || b?.shape !== "hopper") return true;
  if (c.cooldown > 0) c.cooldown--;
  if (c.cooldown > 0 || adjacentPower(w,x,y,z)) return true;
  const [dx,dy,dz] = faces[b.state.facing];
  const tx=x+dx,ty=y+dy,tz=z+dz;
  const output = storageAt(w,tx,ty,tz);
  const moved = transferFirst(c.slots,[0,1,2,3,4],stack =>
    output ? insertSingle(output,stack,b.state.facing) :
      dy===-1 && compostSingle(g,stack,tx,ty,tz));
  if (moved && output?.type === "hopper") output.cooldown = Math.max(8,output.cooldown || 0);
  const above = storageAt(w,x,y+1,z);
  let received = false;
  if (above) {
    const indices = above.type === "furnace" ? [2] : above.slots.map((_,i) => i);
    received = transferFirst(above.slots,indices,stack => insertSingle(c,stack,0));
  } else if (peek(w,x,y+1,z)===B.composter_8 && insertSingle(c,makeStack("bone_meal"),0)) {
    w.set(x,y+1,z,B.composter);
    received = true;
  } else {
    const item = g.drops.find(d => d.count>0 && d.x>=x && d.x<x+1 && d.y>=y+0.7 && d.y<y+1.6 && d.z>=z && d.z<z+1);
    if (item) {
      const {x:dropX,y:dropY,z:dropZ,vx,vy,vz,age,delay,uid,...stack} = item;
      if (!insertSingle(c,stack,0)) return true;
      item.count--;
      received = true;
    }
  }
  if (moved || received) c.cooldown = 8;
  else c.cooldown = 4;
  return true;
}
