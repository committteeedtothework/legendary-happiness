import { HOSTILE_TYPES, MOB_INFO, MAX_Y } from "./data.js";
import { uniqueId } from "./compat.js";
import {
  PSYCHIC_ABILITIES,
  PSYCHIC_DISCIPLINES,
  PSYCHIC_EMOTIONS,
  PSYCHIC_MOBS,
} from "./psychic-data.js";
import {
  clearPsychicCharge,
  newPsychic,
  psychicEnabled,
  psychicEmotion,
  psychicMaxEnergy,
  psychicRank,
  psychicMoveset,
} from "./psychic-state.js";
import { playerEye } from "./player-body.js";
import { moveBody } from "./physics.js";
import {
  standVisible,
  protectedPoint,
  standLocked,
} from "./stand-abilities.js";
import { weatherColumnLoaded } from "./weather-spatial.js";
import { danceLocked } from "./verity-simulation.js";

const bounds = (number, max) => Math.max(0, Math.min(max, number));
const resolve = (game) =>
  game.multiplayer?.peer
    ? game.multiplayer.gameFor(game.multiplayer.peer)
    : game;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const heading = (p) => ({
  x: -Math.sin(p.yaw) * Math.cos(p.pitch),
  y: Math.sin(p.pitch),
  z: -Math.cos(p.yaw) * Math.cos(p.pitch),
});
const eye = (p) => ({ x: p.x, y: p.y + playerEye(p), z: p.z });
const point = (p, d, n) => ({
  x: p.x + d.x * n,
  y: p.y + d.y * n,
  z: p.z + d.z * n,
});
const mid = (e) => ({
  x: e.x,
  y: e.y + (MOB_INFO[e.type]?.height || 0.4) * 0.5,
  z: e.z,
});
const notify = (g, msg) => {
  g.ui?.toast?.(msg);
  return false;
};
const cue = (game, effect, target) => {
  if (game.multiplayer?.peer) game.multiplayer.peer.psychicCue = effect;
  else game.psychicSound?.(effect, target);
};
export function canCastPsychic(g) {
  const p = g.player;
  return (
    psychicEnabled(g) &&
    !!p &&
    p.health > 0 &&
    !p.multiplayerAway &&
    !danceLocked(p) &&
    !p.riftGrip &&
    !p.horseId &&
    !p.boatId &&
    !standLocked(g)
  );
}
const validTarget = (g, e) =>
  e.hp > 0 &&
  HOSTILE_TYPES.has(e.type) &&
  !e.pvpId &&
  !(e.possessed > 0) &&
  weatherColumnLoaded(g.world, e.x, e.z) &&
  !protectedPoint(g, e);

const immuneToControl = new Set([
  "watcher",
  "devin_guardian",
  "mad_titan",
  "enderman",
  "shulker",
  "dragoon",
  "end_crystal",
]);
const canControl = (e) =>
  !PSYCHIC_MOBS[e.type]?.boss &&
  !e.encounter &&
  !MOB_INFO[e.type]?.aquatic &&
  !immuneToControl.has(e.type);

function nearby(g, center, radius, max = 12) {
  const list = [];
  for (const e of g.entities) {
    if (
      Math.abs(e.x - center.x) > radius ||
      Math.abs(e.z - center.z) > radius ||
      Math.abs(e.y - center.y) > radius ||
      !validTarget(g, e)
    )
      continue;
    if (
      distance(mid(e), center) <= radius &&
      standVisible(g.world, center, mid(e))
    )
      list.push(e);
    if (list.length === max) break;
  }
  return list;
}
function aim(g, range, filter, list = g.entities, max = 1) {
  const from = eye(g.player),
    dir = heading(g.player);
  const wall = g.world.raycast(from, dir, range, true);
  let closest = [];
  for (const e of list) {
    if (
      Math.abs(e.x - from.x) > range ||
      Math.abs(e.z - from.z) > range ||
      !filter(e)
    )
      continue;
    const target = mid(e);
    const dx = target.x - from.x,
      dy = target.y - from.y,
      dz = target.z - from.z;
    const along = dx * dir.x + dy * dir.y + dz * dir.z;
    if (along < 0.15 || along > (wall?.distance ?? range)) continue;
    const cross = Math.hypot(
      dx - along * dir.x,
      dy - along * dir.y,
      dz - along * dir.z,
    );
    if (
      cross >
        0.48 +
          (PSYCHIC_MOBS[e.type]?.boss ? 0.45 : 0) +
          along * (max > 1 ? 0.1 : 0.025) ||
      !standVisible(g.world, from, target)
    )
      continue;
    closest.push({ target: e, along });
    closest.sort((a, b) => a.along - b.along);
    if (closest.length > max) closest.pop();
  }
  return closest.map((a) => a.target);
}
function nudge(g, target, destination, maximum) {
  const drop = !target.type;
  const d = distance(target, destination);
  if (d <= 0.02 || protectedPoint(g, target)) return;
  const ratio = Math.min(1, maximum / d);
  const dx = (destination.x - target.x) * ratio;
  const dy = (destination.y - target.y) * ratio;
  const dz = (destination.z - target.z) * ratio;
  if (protectedPoint(g, { x: target.x + dx, z: target.z + dz })) return;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / 0.19));
  for (let i = 0; i < steps; i++) {
    moveBody(
      g.world,
      target,
      dx / steps,
      dy / steps,
      dz / steps,
      drop ? 0.22 : MOB_INFO[target.type]?.height || 1.8,
      drop ? 0.2 : MOB_INFO[target.type]?.width || 0.65,
      0,
    );
  }
  target.vy = 0;
  if (drop) target.delay = Math.max(3, target.delay || 0);
}
function learned(s, id) {
  return Math.min(4, Math.floor((s.mastery[id] || 0) / 5));
}
function finish(g, ability, cost, charge, graphic = ability) {
  const s = g.player.psychic;
  s.energy = Math.max(0, s.energy - cost);
  (s.cooldowns ||= {})[ability] = PSYCHIC_ABILITIES[ability].delay;
  s.gesture = 16;
  s.vfx = graphic;
  s.vfxTicks = 12;
  s.vfxSerial = ((s.vfxSerial || 0) + 1) % 65536;
  s.mastery[ability] = Math.min(24, (s.mastery[ability] || 0) + 1);
  if (s.mastery[ability] % 5 === 0 && s.mastery[ability] <= 20)
    s.xp = Math.min(192, s.xp + 4);
  if (s.discipline === "toichiro" && !["release", "absorb"].includes(ability))
    s.reserve = bounds(s.reserve + (charge > 0.5 ? 11 : 5), 100);
  cue(g, graphic);
  return true;
}
function toggleFlight(g, s) {
  s.flight = !s.flight;
  g.player.fallStart = g.player.y;
}
export function usePsychicAction(g, request, damage) {
  if (
    !psychicEnabled(g) ||
    g.multiplayer?.isGuest ||
    !request ||
    typeof request !== "object"
  )
    return false;
  const player = g.player;
  if (!canCastPsychic(g)) return false;
  if (request.action === "consult") {
    if (!player.psychic) {
      player.psychic = newPsychic(g.mode === "creative");
      cue(g, "detect");
    }
    return true;
  }
  const s = player.psychic;
  if (!s) return notify(g, "Consult the office to unlock psychic abilities.");
  const spec = PSYCHIC_DISCIPLINES[s.discipline];
  const book = psychicMoveset(s);
  if (request.action === "discipline") {
    if (!s.unlocked.includes(request.id) || s.active || s.held?.length)
      return false;
    s.discipline = request.id;
    s.selected = PSYCHIC_DISCIPLINES[s.discipline].abilities[0];
    s.guard = 0;
    s.reinforce = false;
    s.flight = false;
    clearPsychicCharge(s);
    return true;
  }
  if (request.action === "select") {
    if (!book.includes(request.id)) return false;
    s.selected = request.id;
    clearPsychicCharge(s);
    return true;
  }
  if (request.action === "suppress") {
    if (s.active || s.rest || s.energy < 8 || s.pressure < 1) return false;
    s.energy -= 8;
    s.pressure = Math.max(0, s.pressure - 28);
    s.stability = bounds(s.stability + 16, 100);
    s.rest = 50;
    cue(g, "barrier");
    return true;
  }
  if (request.action === "borrowed") {
    if (s.discipline !== "reigen" || s.stage < 7 || s.borrowedUsed || s.active)
      return false;
    s.borrowedUsed = true;
    s.energy = psychicMaxEnergy(s);
    s.active = {
      kind: "borrowed",
      mood: "gratitude",
      ticks: 320,
      stability: 100,
    };
    s.selected = "blast";
    clearPsychicCharge(s);
    s.gesture = 16;
    cue(g, "awakening");
    return true;
  }
  if (request.action === "cancel-charge") {
    clearPsychicCharge(s);
    return true;
  }
  if (request.action === "cancel") {
    clearPsychicCharge(s);
    s.held = [];
    s.flight = false;
    s.reinforce = false;
    s.guard = 0;
    return true;
  }
  const releasing = request.action === "release";
  const id =
    request.id === undefined
      ? releasing
        ? s.chargingAbility
        : s.selected
      : request.id;
  if (!book.includes(id)) return false;
  if (request.action === "press") {
    if (s.charging || s.cooldowns?.[id] > 0) return false;
    s.charging = true;
    s.chargingAbility = id;
    s.charge = 0;
    return true;
  }
  if (releasing) {
    if (!s.charging || s.chargingAbility !== id) return false;
  } else if (request.action !== "quick" || s.charging) return false;
  const charge = releasing ? (s.charge || 0) / 28 : 0;
  if (releasing) clearPsychicCharge(s);
  if (s.cooldowns?.[id] > 0) return false;
  if (s.rest && ["flight", "reinforce", "release"].includes(id))
    return notify(g, "Recover before using that ability.");
  const [, , powerFactor, shieldFactor, energyFactor] = s.active
    ? PSYCHIC_EMOTIONS[s.active.mood]
    : [null, null, 1, 1, 1];
  const unknown = s.active?.kind === "unknown";
  const cost =
    (PSYCHIC_ABILITIES[id].cost *
      spec.cost *
      energyFactor *
      (1 + charge * 0.38)) /
    (1 + learned(s, id) * 0.04);
  if (
    s.energy < cost &&
    !((id === "flight" && s.flight) || (id === "reinforce" && s.reinforce))
  )
    return notify(g, "Too little psychic energy.");
  const from = eye(player),
    dir = heading(player);
  const range = 12 + psychicRank(s) * 0.6 + (unknown ? 5 : 0);
  const power =
    spec.power *
    powerFactor *
    (1 + psychicRank(s) * 0.06 + charge * 0.65) *
    (unknown ? 1.25 : 1);
  const affected = resolve(g);
  const hit = (e, base, kind = "psychic") =>
    damage(g, e, base * power, { kind, knockback: 0.2, source: player });
  const direct = (r = range, filter = (target) => validTarget(g, target)) =>
    aim(g, r, filter)[0];

  if (id === "grip") {
    if (s.held?.length) {
      for (const e of s.held
        .map(
          (key) =>
            affected.entities.find((target) => target.id === key) ||
            affected.drops.find((target) => target.psychicCarry === key),
        )
        .filter(Boolean)) {
        if (distance(e, player) > range || protectedPoint(g, e)) continue;
        nudge(g, e, point(e, dir, 6), 1.9 + charge * 2.3);
        if (e.type && validTarget(g, e)) hit(e, 4.5 + charge * 4);
        else if (!e.type) e.vy = 3 + 4 * charge;
      }
      s.held = [];
    } else {
      const count =
        s.discipline === "mob" && (unknown || psychicRank(s) >= 4) ? 3 : 1;
      const grabbed = aim(
        g,
        range,
        (target) => validTarget(g, target) && canControl(target),
        g.entities,
        count,
      );
      if (!grabbed.length)
        grabbed.push(
          ...aim(
            g,
            range,
            (drop) =>
              drop.count > 0 &&
              weatherColumnLoaded(g.world, drop.x, drop.z) &&
              !protectedPoint(g, drop),
            affected.drops,
          ),
        );
      if (!grabbed.length)
        return notify(g, "Aim at an enemy or a dropped item.");
      s.held = grabbed.map((e) =>
        e.type ? e.id : (e.psychicCarry ||= uniqueId()),
      );
      s.holdTicks = 100;
    }
  } else if (id === "blast") {
    if ((affected.hostileProjectiles ||= []).length >= 48) return false;
    const speed = s.discipline === "teru" ? 1.15 : 0.85;
    affected.hostileProjectiles.push({
      id: uniqueId(),
      ...point(from, dir, 0.18),
      vx: dir.x * speed,
      vy: dir.y * speed,
      vz: dir.z * speed,
      owner: (player.aquaticId ||= uniqueId()),
      playerArrow: true,
      arcane: true,
      psychic: true,
      psiRadius: charge > 0.5 ? (s.discipline === "sho" ? 3.7 : 2.8) : 0,
      age: 0,
      damage: 7.5 * power,
      psiRange: range + 4,
      psiSpeed: speed,
    });
  } else if (id === "flight") {
    if (s.flight) {
      toggleFlight(g, s);
      return finish(g, id, 0, charge);
    }
    toggleFlight(g, s);
  } else if (id === "reinforce") {
    if (s.reinforce) {
      s.reinforce = false;
      return finish(g, id, 0, charge);
    }
    s.reinforce = true;
  } else if (id === "barrier" || id === "umbrella") {
    s.guard = Math.floor((48 + 42 * charge) * Math.min(1.5, shieldFactor));
    s.omni = id === "umbrella" || (charge > 0.45 && s.discipline !== "ritsu");
    if (id === "umbrella") {
      for (const peer of g.multiplayer?.peers?.values?.() || []) {
        if (
          peer.player !== player &&
          peer.context?.dimension === g.dimension &&
          !peer.player.multiplayerAway &&
          peer.player.health > 0 &&
          distance(peer.player, player) < 6 &&
          peer.player.psychic?.energy > 2
        ) {
          peer.player.psychic.guard = 40;
          peer.player.psychic.omni = true;
        }
      }
    }
  } else if (id === "absorb") {
    s.absorb = 13 + Math.floor(charge * 9);
  } else if (id === "detect") {
    s.detect = 100 + Math.floor(charge * 80);
  } else if (
    id === "possess" ||
    id === "exorcise" ||
    id === "salt" ||
    id === "surprise"
  ) {
    const target = direct(
      id === "salt" || id === "surprise" ? 5 : range,
      (e) =>
        validTarget(g, e) &&
        (id === "surprise" ||
          (id === "possess" ? canControl(e) : !!PSYCHIC_MOBS[e.type])),
    );
    if (!target)
      return notify(
        g,
        id === "possess"
          ? "Aim at an ordinary hostile."
          : "Aim at the encounter target.",
      );
    if (id === "possess") {
      target.possessed = 95;
      target.turn = 0;
    } else if (id === "surprise") {
      if (canControl(target)) target.psychicStun = 25;
      hit(target, 3, "melee");
    } else hit(target, id === "salt" ? 5.5 : 15, "exorcism");
  } else if (id === "surge" || id === "dodge" || id === "rush") {
    const direction = id === "dodge" ? { x: -dir.x, y: 0, z: -dir.z } : dir;
    nudge(g, player, point(player, direction, 5), id === "surge" ? 3.4 : 1.8);
    player.fallStart = player.y;
    if (g.multiplayer?.peer) g.multiplayer.peer.teleport = true;
    if (id === "dodge") s.dodge = 9;
    if (id === "rush") {
      const target = direct(3.5);
      if (target) hit(target, 5, "melee");
    }
  } else if (id === "consult") {
    player.health = Math.min(20, player.health + 3);
    for (const peer of g.multiplayer?.peers?.values?.() || [])
      if (
        peer.player.health > 0 &&
        peer.context?.dimension === g.dimension &&
        distance(peer.player, player) < 4
      )
        peer.player.health = Math.min(20, peer.player.health + 2);
  } else {
    const focus = id === "attract" ? point(from, dir, 3.5) : from;
    const radius =
      (id === "release" ? 7 : 4.6) + charge * 2 + (unknown ? 2 : 0);
    const targets = nearby(g, focus, radius);
    if (id === "release" && s.reserve < 18)
      return notify(g, "Build a larger energy reserve first.");
    for (const target of targets) {
      if (id === "restraint" || id === "distract") {
        if (canControl(target))
          target.psychicStun =
            id === "restraint" ? 30 + Math.floor(charge * 22) : 24;
      } else {
        const d = distance(target, focus) || 1;
        if (canControl(target))
          nudge(
            g,
            target,
            id === "attract"
              ? focus
              : point(
                  target,
                  {
                    x: (target.x - focus.x) / d,
                    y: 0.16,
                    z: (target.z - focus.z) / d,
                  },
                  4,
                ),
            2.2,
          );
        if (id !== "attract")
          hit(target, id === "release" ? 5 + s.reserve * 0.12 : 6);
      }
    }
    if (id === "release") s.reserve = 0;
  }
  return finish(g, id, cost, charge);
}

export function tickPsychic(g, damage) {
  const p = g.player,
    s = p.psychic;
  if (!s || g.multiplayer?.isGuest) return;
  if (!canCastPsychic(g)) {
    s.held = [];
    s.flight = false;
    s.reinforce = false;
    clearPsychicCharge(s);
    s.guard = 0;
    if (!p.health) s.active = null;
    return;
  }
  for (const key of [
    "guard",
    "dodge",
    "guardFlash",
    "absorb",
    "gesture",
    "vfxTicks",
    "detect",
    "rest",
  ])
    if (s[key] > 0) s[key]--;
  for (const key of Object.keys(s.cooldowns || {}))
    if (s.cooldowns[key] > 0) s.cooldowns[key]--;
  if (s.charging) s.charge = Math.min(28, (s.charge || 0) + 1);
  if (s.flight && (p.inWater || p.y >= MAX_Y + 32)) s.flight = false;
  const burn =
    (s.flight ? 0.48 : 0) +
    (s.reinforce ? 0.4 : 0) +
    (s.held?.length ? 0.25 * s.held.length : 0);
  s.energy = bounds(
    s.energy + (burn ? -burn : s.rest ? 0.22 : 0.3 + psychicRank(s) * 0.035),
    psychicMaxEnergy(s),
  );
  if (s.energy < 0.5) {
    s.flight = false;
    s.reinforce = false;
    s.held = [];
    s.guard = 0;
  }
  const affected = resolve(g);
  if (s.held?.length && --s.holdTicks > 0) {
    const focus = point(eye(p), heading(p), 3.2);
    s.held = s.held.filter((id, i) => {
      const e =
        affected.entities.find((e) => e.id === id) ||
        affected.drops.find((drop) => drop.psychicCarry === id);
      if (
        !e ||
        e.hp <= 0 ||
        distance(p, e) > 12 ||
        !(e.type ? validTarget(g, e) : e.count > 0)
      )
        return false;
      if (e.type) e.psychicStun = 2;
      nudge(
        g,
        e,
        { x: focus.x + (i % 2) * 0.9, y: focus.y + 0.2 * i, z: focus.z },
        0.34,
      );
      return true;
    });
  } else if (s.held?.length) s.held = [];
  if (s.absorb > 0) {
    const bolt = affected.hostileProjectiles?.find(
      (q) =>
        q.arcane &&
        !q.playerArrow &&
        !q.reflected &&
        distance(q, eye(p)) <= 2.4 &&
        standVisible(g.world, eye(p), q),
    );
    if (bolt) {
      affected.hostileProjectiles.splice(
        affected.hostileProjectiles.indexOf(bolt),
        1,
      );
      s.energy = bounds(s.energy + 11, psychicMaxEnergy(s));
      if (s.discipline === "toichiro") s.reserve = bounds(s.reserve + 16, 100);
      s.absorb = 0;
      cue(g, "absorb");
    }
  }
  if (s.active) {
    s.active.ticks--;
    if (s.active.kind === "unknown") {
      s.active.stability = Math.max(0, s.active.stability - 0.27);
      if (s.active.ticks % 35 === 0)
        for (const e of nearby(g, eye(p), 4.6, 4))
          damage(g, e, 2, { source: p, kind: "psychic", knockback: 0.5 });
    }
    if (s.active.ticks <= 0 || s.active.stability <= 0) {
      s.active = null;
      s.rest = 260;
      s.pressure = 0;
      s.energy = Math.min(s.energy, 10);
      s.flight = s.reinforce = false;
      s.held = [];
      if (s.discipline === "reigen") {
        s.selected = "salt";
        clearPsychicCharge(s);
      }
      cue(g, "exhaustion");
    }
  } else if (!s.rest && s.discipline === "mob" && s.pressure >= 100) {
    const unknown = p.health <= 4 && s.stability < 55;
    s.active = {
      kind: unknown ? "unknown" : "hundred",
      mood: s.mood,
      ticks: unknown ? 280 : 340,
      stability: 100,
    };
    s.gesture = 16;
    s.energy = psychicMaxEnergy(s);
    s.pressure = 0;
    cue(g, unknown ? "unknown" : "awakening");
  } else if (!s.rest && s.discipline === "toichiro" && s.reserve >= 100) {
    s.reserve = 0;
    s.active = {
      kind: "overload",
      mood: "hostility",
      ticks: 125,
      stability: 100,
    };
    for (const e of nearby(g, eye(p), 5, 5))
      damage(g, e, 9, { source: p, kind: "psychic", knockback: 0.65 });
    cue(g, "awakening");
  }
  if (g.tickCount % 30 === 0) {
    if (p.hurt > 0) s.stability = Math.max(25, s.stability - 2);
    else s.stability = bounds(s.stability + 1, 100);
  }
}
