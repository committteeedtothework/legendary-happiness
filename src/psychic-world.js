import { B, HOSTILE_TYPES } from "./data.js";
import { uniqueId } from "./compat.js";
import { hash } from "./random.js";
import {
  PSYCHIC_CASES,
  PSYCHIC_DISCIPLINES,
  PSYCHIC_MOBS,
} from "./psychic-data.js";
import { psychicEmotion, psychicEnabled } from "./psychic-state.js";
import { canCastPsychic } from "./psychic-combat.js";
import { collides, moveBody } from "./physics.js";
import { weatherColumnLoaded } from "./weather-spatial.js";
import { protectedPoint, standVisible } from "./stand-abilities.js";
import { damagePlayer, survivalPlayers } from "./coop-players.js";
import { fireHostileProjectile } from "./hostile-combat.js";
import { ruleEnabled } from "./world-rules.js";
import {
  discoverPsychicSite,
  psychicOffice,
  psychicSiteForSignal,
  tickPsychicOffice,
} from "./psychic-sites.js";

const spacing = 144;
const distance = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
const elevation = (p, offset = 0.9) => ({ x: p.x, y: p.y + offset, z: p.z });
const root = (g) =>
  g.multiplayer?.peer ? g.multiplayer.gameFor(g.multiplayer.peer) : g;
const ownerId = (player) => (player.psychicId ||= uniqueId());

function safeSite(g, x, z, aroundY, type) {
  if (!weatherColumnLoaded(g.world, x, z) || protectedPoint(g, { x, z }))
    return null;
  const size = PSYCHIC_MOBS[type];
  for (let delta = 4; delta >= -6; delta--) {
    const y = Math.floor(aroundY) + delta;
    const ground = g.world.get(x, y - 1, z);
    if (
      !g.world.solid(x, y - 1, z) ||
      [B.cactus, B.magma].includes(ground) ||
      g.world.get(x, y, z) ||
      collides(g.world, { x, y, z }, size.height, size.width)
    )
      continue;
    return { x, y, z };
  }
  return null;
}
function spawn(g, type, at, owner, natural = false) {
  const spec = PSYCHIC_MOBS[type];
  const entities = root(g).entities;
  if (natural && entities.filter((e) => e.psiNatural && e.hp > 0).length >= 12)
    return null;
  if (
    entities.filter(
      (e) => PSYCHIC_MOBS[e.type] && e.hp > 0 && distance(e, at) < 64,
    ).length >= 8
  )
    return null;
  const id = uniqueId();
  const players = survivalPlayers(
    g.multiplayer?.peer ? g.multiplayer.gameFor(g.multiplayer.peer) : g,
  );
  const hp =
    spec.health *
    (spec.boss ? 1 + Math.min(3, Math.max(0, players.length - 1)) * 0.24 : 1);
  entities.push({
    id,
    type,
    ...at,
    hp,
    maxHp: hp,
    age: 0,
    yaw: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    onGround: false,
    hurt: 0,
    attack: 0,
    psychicOwner: owner,
    persistent: !!owner,
    psiCooldown: 22,
    psiPhase: 1,
    psiGuard: 0,
    psiNatural: natural,
  });
  return id;
}

function spawnNearPlayer(g, type, owner) {
  const p = g.player;
  for (const radius of [8, 6, 11])
    for (let i = 0; i < 12; i++) {
      const angle = -p.yaw + (i * Math.PI) / 6;
      const at = safeSite(
        g,
        Math.floor(p.x + Math.sin(angle) * radius) + 0.5,
        Math.floor(p.z - Math.cos(angle) * radius) + 0.5,
        p.y,
        type,
      );
      if (at && standVisible(g.world, elevation(p, 1.5), elevation(at)))
        return spawn(g, type, at, owner);
    }
  return null;
}

export function psychicPracticeUnavailable(g, type) {
  if (!psychicEnabled(g))
    return "Enable Psychic Encounters in the present Overworld.";
  if (g.mode !== "creative")
    return "Start this boss through the office cases in Survival.";
  if (activePsychicBoss(g, type))
    return "This practice encounter is already active.";
  return "";
}
export function summonPsychicPractice(g, type) {
  if (
    !PSYCHIC_MOBS[type]?.boss ||
    psychicPracticeUnavailable(g, type) ||
    g.multiplayer?.isGuest
  )
    return false;
  const id = spawnNearPlayer(g, type, null);
  if (!id) return false;
  Object.assign(
    root(g).entities.find((e) => e.id === id),
    { psychicPractice: true, persistent: true },
  );
  return true;
}
export function activePsychicBoss(g, type) {
  if (g.dimension !== "overworld") return null;
  return root(g).entities?.find(
    (e) =>
      e.type === type &&
      e.hp > 0 &&
      (e.psychicPractice ||
        (e.psychicOwner &&
          e.psychicOwner === g.player.psychicId &&
          e.id === g.player.psychic?.mission)),
  );
}
export function endPsychicBoss(g, type) {
  const active = activePsychicBoss(g, type);
  if (!active || g.multiplayer?.isGuest) return false;
  if (!active.psychicPractice) return endPsychicCase(g);
  removePsychicActor(root(g), active.id);
  return true;
}
function removePsychicActor(realm, id) {
  const index = realm.entities.findIndex((e) => e.id === id);
  if (index < 0) return;
  realm.entities.splice(index, 1);
  for (let i = realm.hostileProjectiles.length - 1; i >= 0; i--)
    if (
      realm.hostileProjectiles[i].owner === id ||
      realm.hostileProjectiles[i].source === id
    )
      realm.hostileProjectiles.splice(i, 1);
}

function spawnOutsideOffice(g, p, type, owner) {
  const office = psychicOffice(g);
  if (
    !office ||
    Math.abs(p.x - office.x) > 5 ||
    Math.abs(p.z - office.z) > 5 ||
    Math.abs(p.y - office.y) > 3
  )
    return null;
  for (const [dx, dz] of [
    [0, -9],
    [-3, -8],
    [3, -8],
    [-8, -4],
    [8, -4],
  ]) {
    const at = safeSite(
      g,
      office.x + dx + 0.5,
      office.z + dz + 0.5,
      office.y,
      type,
    );
    if (at) return spawn(g, type, at, owner);
  }
  return null;
}

export function startPsychicCase(g) {
  const s = g.player.psychic;
  if (
    !s ||
    !canCastPsychic(g) ||
    g.multiplayer?.isGuest ||
    s.stage >= PSYCHIC_CASES.length
  )
    return false;
  if (g.difficulty === "peaceful" && g.mode !== "creative") {
    g.ui.toast("Consultation cases require a hostile difficulty.");
    return false;
  }
  const existing = root(g).entities.find((e) => e.id === s.mission && e.hp > 0);
  if (existing) {
    g.ui.toast(
      `The current case is near ${Math.floor(existing.x)}, ${Math.floor(existing.z)}.`,
    );
    return false;
  }
  const p = g.player;
  const type = PSYCHIC_CASES[s.stage].foe;
  const owner = ownerId(p);
  s.mission =
    spawnOutsideOffice(g, p, type, owner) || spawnNearPlayer(g, type, owner);
  if (s.mission) {
    const actor = root(g).entities.find((e) => e.id === s.mission);
    g.ui.toast(
      `${PSYCHIC_CASES[s.stage].name} · ${Math.floor(actor.x)}, ${Math.floor(actor.z)}`,
    );
    psychicEmotion(g, p, "courage", 13);
    return true;
  }
  g.ui.toast("The office needs an open, unprotected site in sight.");
  return false;
}

export function endPsychicCase(g) {
  const s = g.player.psychic;
  if (!s?.mission || g.multiplayer?.isGuest) return false;
  const realm = root(g);
  if (
    realm.entities.some(
      (e) => e.id === s.mission && e.psychicOwner === g.player.psychicId,
    )
  )
    removePsychicActor(realm, s.mission);
  s.mission = null;
  return true;
}

export function recordPsychicDefeat(g, e) {
  if (!PSYCHIC_MOBS[e.type] || e.psychicPractice) return;
  const finisher = g.player;
  if (finisher.psychic) {
    finisher.psychic.xp = Math.min(
      192,
      finisher.psychic.xp + (PSYCHIC_MOBS[e.type].boss ? 9 : 3),
    );
    psychicEmotion(g, finisher, "courage", 16);
  }
  const players = [...new Set([finisher, ...survivalPlayers(root(g))])];
  const player = players.find(
    (p) =>
      p.psychicId &&
      p.psychicId === e.psychicOwner &&
      p.psychic?.mission === e.id,
  );
  if (!player) return;
  const s = player.psychic;
  const next = PSYCHIC_CASES[s.stage];
  if (next?.foe !== e.type) return;
  s.mission = null;
  s.stage++;
  s.xp = Math.min(192, s.xp + 15);
  s.stability = Math.min(100, s.stability + 8);
  if (next.unlock && !s.unlocked.includes(next.unlock))
    s.unlocked.push(next.unlock);
  psychicEmotion(g, player, "gratitude", 22);
  const ctx =
    player === finisher
      ? g
      : root(g).multiplayer?.peerForPlayer?.(player)?.context;
  ctx?.ui?.toast?.(
    next.unlock
      ? `Case closed. ${PSYCHIC_DISCIPLINES[next.unlock].name} discipline unlocked.`
      : "The Divine Tree has fallen. The office has one last favor for Reigen.",
  );
}

export function psychicAnomaly(g) {
  const { seedInt } = g.world;
  const rx = Math.floor(g.player.x / spacing),
    rz = Math.floor(g.player.z / spacing);
  let nearest;
  for (let z = rz - 1; z <= rz + 1; z++)
    for (let x = rx - 1; x <= rx + 1; x++) {
      if (hash(x, 928, z, seedInt) > 0.36) continue;
      const at = {
        id: `${x},${z}`,
        x: x * spacing + 25 + Math.floor(hash(x, 329, z, seedInt) * 94) + 0.5,
        z: z * spacing + 25 + Math.floor(hash(x, 781, z, seedInt) * 94) + 0.5,
      };
      const d = distance(g.player, at);
      if (!nearest || d < nearest.distance) nearest = { ...at, distance: d };
    }
  return nearest;
}
export function tickPsychicEncounters(g) {
  if (!psychicEnabled(g) || g.multiplayer?.isGuest || g.tickCount % 40 !== 0)
    return;
  if (g.player.health <= 0 || g.player.multiplayerAway) return;
  tickPsychicOffice(g);
  const s = g.player.psychic;
  const signal = psychicAnomaly(g);
  if (!signal || signal.distance > 64) return;
  const site =
    g.tickCount % 80 === 0
      ? discoverPsychicSite(g, signal) || psychicSiteForSignal(g, signal)
      : psychicSiteForSignal(g, signal);
  const approach = site ? { x: site.x + 0.5, z: site.z - 1.5 } : signal;
  if (
    !s ||
    distance(g.player, approach) > 22 ||
    s.discoveries.includes(signal.id)
  )
    return;
  if (!ruleEnabled(g, "doMobSpawning") || g.difficulty === "peaceful") return;
  if (!weatherColumnLoaded(g.world, approach.x, approach.z)) return;
  const terrain = g.world.terrain(approach.x, approach.z);
  if (terrain.village || terrain.structure) return;
  const types = [
    "wandering_spirit",
    "possessing_spirit",
    "claw_esper",
    "claw_warden",
  ];
  const type =
    types[
      Math.floor(
        hash(Math.floor(site.x), 783, Math.floor(site.z), g.world.seedInt) *
          types.length,
      )
    ];
  const at = safeSite(
    g,
    approach.x,
    approach.z,
    site?.y ?? terrain.h + 1,
    type,
  );
  if (at && spawn(g, type, at, null, true)) {
    s.discoveries = [...s.discoveries.slice(-31), signal.id];
    s.xp = Math.min(192, s.xp + 4);
    g.ui?.toast?.("A spiritual anomaly is nearby.");
    psychicEmotion(g, g.player, "ecstasy", 9);
    g.psychicSound?.("detect", at);
  }
}

function commandedTarget(g, entity) {
  return (
    entity.psiCommand &&
    g.entities.find(
      (target) =>
        target.id === entity.psiCommand &&
        target.hp > 0 &&
        !target.possessed &&
        HOSTILE_TYPES.has(target.type) &&
        distance(entity, target) <= 18 &&
        !protectedPoint(g, target),
    )
  );
}

export function tickPsychicEnemy(g, e, damage) {
  const spec = PSYCHIC_MOBS[e.type];
  if (!spec) {
    if (!(e.possessed > 0)) return false;
    if (!psychicEnabled(g)) {
      e.possessed = 0;
      return false;
    }
    e.possessed--;
    if (!weatherColumnLoaded(g.world, e.x, e.z)) return true;
    const target =
      commandedTarget(g, e) ||
      g.entities.find(
        (other) =>
          other !== e &&
          other.hp > 0 &&
          !other.possessed &&
          HOSTILE_TYPES.has(other.type) &&
          distance(e, other) < 7 &&
          !protectedPoint(g, other),
      );
    if (target) {
      const gap = distance(e, target) || 1;
      if (gap > 1.5)
        moveBody(
          g.world,
          e,
          ((target.x - e.x) * 0.13) / gap,
          -0.12,
          ((target.z - e.z) * 0.13) / gap,
        );
      else if (
        e.possessed % 18 === 0 &&
        standVisible(g.world, elevation(e), elevation(target))
      )
        damage(g, target, 4, { source: e, reward: false, kind: "psychic" });
    }
    return true;
  }
  if (
    e.psiNatural &&
    g.tickCount % 40 === 0 &&
    ![g.player, ...survivalPlayers(g)].some(
      (p) => !p.multiplayerAway && distance(e, p) <= 128,
    )
  ) {
    e.hp = 0;
    return true;
  }
  if (
    !psychicEnabled(g) ||
    (g.difficulty === "peaceful" && g.mode !== "creative") ||
    !weatherColumnLoaded(g.world, e.x, e.z)
  ) {
    e.psiWindup = 0;
    return true;
  }
  e.possessed = Math.max(0, (e.possessed || 0) - 1);
  e.psychicStun = Math.max(0, (e.psychicStun || 0) - 1);
  e.psiGuard = Math.max(0, (e.psiGuard || 0) - 1);
  e.hurt = Math.max(0, e.hurt - 0.05);
  e.age++;
  if (e.psychicStun) {
    e.psiWindup = 0;
    return true;
  }

  const ordered = e.possessed ? commandedTarget(g, e) : null;
  const players = survivalPlayers(g);
  if (g.mode === "creative" && !g.player.multiplayerAway)
    players.push(g.player);
  const candidates = e.possessed
    ? g.entities.filter(
        (target) =>
          target !== e &&
          target.hp > 0 &&
          HOSTILE_TYPES.has(target.type) &&
          !target.possessed,
      )
    : players;
  let target,
    nearest = 42;
  for (const actor of ordered ? [ordered] : candidates) {
    const d = distance(e, actor);
    if (!e.possessed && actor.psychic?.bend > 0 && d > 3.2) continue;
    if (
      d < nearest &&
      Math.abs(actor.y - e.y) < 12 &&
      !protectedPoint(g, actor)
    ) {
      target = actor;
      nearest = d;
    }
  }
  if (!target) {
    e.psiWindup = 0;
    if (e.psiNatural && e.age > 1200) e.hp = 0;
    return true;
  }
  const dx = target.x - e.x,
    dz = target.z - e.z;
  e.yaw = Math.atan2(-dx, -dz);
  const ratio = e.hp / e.maxHp;
  const phase = spec.boss ? (ratio < 0.29 ? 3 : ratio < 0.66 ? 2 : 1) : 1;
  if (phase > e.psiPhase) {
    e.psiPhase = phase;
    e.psiWindup = 26;
    e.psiPattern =
      spec.behavior === "mogami"
        ? "mirage"
        : spec.behavior === "tree"
          ? "roots"
          : "overload";
  }
  if (e.psiWindup > 0) {
    if (--e.psiWindup > 0) return true;
    const force =
      (spec.boss ? 5 + phase * 0.7 : 3.5) *
      (g.difficulty === "hard" ? 1.18 : g.difficulty === "easy" ? 0.72 : 1);
    if (e.psiPattern === "ward") {
      e.psiGuard = 38;
    } else if (["roots", "overload", "siphon"].includes(e.psiPattern)) {
      const radius =
        e.psiPattern === "siphon" ? 3.6 : e.psiPattern === "roots" ? 5.5 : 7;
      for (const p of candidates)
        if (
          distance(e, p) < radius &&
          Math.abs(p.y - e.y) < 3 &&
          standVisible(g.world, elevation(e), elevation(p))
        ) {
          if (e.possessed)
            damage(g, p, force, { reward: false, source: e, kind: "psychic" });
          else damagePlayer(g, p, force, spec.name, e);
          const d = Math.max(0.2, distance(p, e));
          const sign = e.psiPattern === "siphon" ? -1 : 1;
          p.vx += ((sign * (p.x - e.x)) / d) * 4;
          p.vz += ((sign * (p.z - e.z)) / d) * 4;
          if (e.psiPattern !== "siphon") p.vy = Math.max(p.vy || 0, 3.2);
        }
    } else if (e.possessed) {
      if (
        nearest <= 7 &&
        standVisible(g.world, elevation(e), elevation(target))
      )
        damage(g, target, force, { reward: false, source: e, kind: "psychic" });
    } else if (standVisible(g.world, elevation(e), elevation(target))) {
      const angles =
        e.psiPattern === "mirage"
          ? [-0.18, 0.04, 0.24]
          : phase === 3
            ? [-0.22, 0, 0.22]
            : [0];
      for (const angle of angles)
        fireHostileProjectile(g, e, target, angle, true);
    }
    e.psiCooldown = Math.max(18, 58 - phase * 9);
    return true;
  }
  if (
    --e.psiCooldown <= 0 &&
    nearest < 18 &&
    standVisible(g.world, elevation(e), elevation(target))
  ) {
    e.psiCycle = (e.psiCycle || 0) + 1;
    e.psiPattern =
      spec.behavior === "guard" && e.psiCycle % 3 === 1
        ? "ward"
        : spec.behavior === "siphon" && nearest < 3.6
          ? "siphon"
          : spec.behavior === "tree" && e.psiCycle % 2 === 0
            ? "roots"
            : spec.behavior === "overload" && e.psiCycle % 3 === 0
              ? "overload"
              : spec.behavior === "mogami" && e.psiCycle % 2 === 0
                ? "mirage"
                : "bolt";
    e.psiWindup =
      e.psiPattern === "roots" || e.psiPattern === "overload"
        ? 26
        : spec.boss
          ? 20
          : 15;
    return true;
  }
  const range = spec.behavior === "siphon" ? 2.6 : e.possessed ? 3 : 7;
  const move = nearest > range + 0.6 ? 1 : nearest < range - 1 ? -0.55 : 0;
  const norm = Math.max(1, nearest);
  const stride = spec.behavior === "claw" ? 0.145 : 0.105;
  const flying = !spec.skin || spec.boss;
  const desiredY = flying
    ? target.y + 0.6 + Math.sin(e.age * 0.13) * 0.45
    : e.y - 0.11;
  const sidestep =
    spec.behavior === "claw" || spec.boss ? Math.sin(e.age * 0.045) * 0.055 : 0;
  moveBody(
    g.world,
    e,
    ((dx * move - (dz * sidestep) / stride) / norm) * stride,
    Math.max(-0.14, Math.min(0.095, desiredY - e.y)),
    ((dz * move + (dx * sidestep) / stride) / norm) * stride,
    spec.height,
    spec.width,
    0.55,
  );
  e.speed = move * stride * 20;
  return true;
}
