import {
  PSYCHIC_ABILITIES,
  PSYCHIC_DISCIPLINES,
  PSYCHIC_EMOTIONS,
  PSYCHIC_CASES,
  PSYCHIC_KEYS,
  PSYCHIC_KEY_CHOICES,
  PSYCHIC_MOBS,
  PSYCHIC_PREVIOUS_MOVES,
} from "./psychic-data.js";

const bound = (value, max, fallback = 0) =>
  Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : fallback;
export const psychicRank = (state) => Math.min(8, Math.floor(state.xp / 24));
export const psychicMaxEnergy = (state) => 60 + psychicRank(state) * 7;
export const psychicEnabled = (game) =>
  game.rules?.psychicContent === true &&
  (game.dimension || "overworld") === "overworld" &&
  !["past", "future"].includes(game.world?.era) &&
  !game.game?.giganto?.active &&
  !game.giganto?.active &&
  !game.biolizard?.active;
export function nearbyPsychicBoss(game) {
  if (!game.active || !psychicEnabled(game)) return null;
  const p = game.player;
  let nearest = null,
    distance = 40;
  for (const actor of game.entities || []) {
    if (
      !PSYCHIC_MOBS[actor.type]?.boss ||
      actor.hp <= 0 ||
      Math.abs(actor.y - p.y) > 18
    )
      continue;
    const gap = Math.hypot(actor.x - p.x, actor.z - p.z);
    if (gap < distance) {
      nearest = actor;
      distance = gap;
    }
  }
  return nearest;
}
export function normalizePsychic(raw) {
  if (!raw || raw.version !== 1) return undefined;
  const stage = Math.floor(bound(raw.stage, PSYCHIC_CASES.length));
  const unlocked = [
    "mob",
    "reigen",
    ...PSYCHIC_CASES.slice(0, stage)
      .map((item) => item.unlock)
      .filter(Boolean),
  ];
  if (raw.creative === true) unlocked.push(...Object.keys(PSYCHIC_DISCIPLINES));
  const discipline = unlocked.includes(raw.discipline) ? raw.discipline : "mob";
  const book = PSYCHIC_DISCIPLINES[discipline].abilities;
  const previous =
    raw.movesetRevision === 1 ? {} : PSYCHIC_PREVIOUS_MOVES[discipline] || {};
  const selected = previous[raw.selected] || raw.selected;
  const mastery = Object.fromEntries(
    Object.entries(raw.mastery || {})
      .filter(([id]) => Object.hasOwn(PSYCHIC_ABILITIES, id))
      .map(([id, n]) => [id, Math.floor(bound(n, 24))]),
  );
  for (const [oldId, id] of Object.entries(previous))
    if (!Object.hasOwn(mastery, id) && Object.hasOwn(mastery, oldId))
      mastery[id] = mastery[oldId];
  const state = {
    version: 1,
    movesetRevision: 1,
    stage,
    unlocked: [...new Set(unlocked)],
    discipline,
    creative: raw.creative === true,
    selected: book.includes(selected) ? selected : book[0],
    xp: Math.floor(bound(raw.xp, 192)),
    energy: 0,
    pressure: bound(raw.pressure, 100),
    stability: bound(raw.stability, 100, 80),
    mood: Object.hasOwn(PSYCHIC_EMOTIONS, raw.mood) ? raw.mood : "courage",
    mastery,
    mission:
      typeof raw.mission === "string" && /^[\w:-]{1,80}$/.test(raw.mission)
        ? raw.mission
        : null,
    discoveries: Array.isArray(raw.discoveries)
      ? [
          ...new Set(
            raw.discoveries
              .slice(-32)
              .filter(
                (id) => typeof id === "string" && /^-?\d+,-?\d+$/.test(id),
              ),
          ),
        ]
      : [],
    borrowedUsed: raw.borrowedUsed === true,
    rest: Math.floor(bound(raw.rest, 600)),
    reserve: bound(raw.reserve, 100),
  };
  state.energy = bound(
    raw.energy,
    psychicMaxEnergy(state),
    psychicMaxEnergy(state),
  );
  return state;
}
export function psychicMoveset(state) {
  if (!state) return [];
  const discipline =
    state.active?.kind === "borrowed" ? "mob" : state.discipline;
  return PSYCHIC_DISCIPLINES[discipline]?.abilities || [];
}

export function clearPsychicCharge(state) {
  state.charging = false;
  state.chargingAbility = null;
  state.charge = 0;
}

export function newPsychic(creative = false) {
  return normalizePsychic({ version: 1, creative });
}
export function psychicBindings(raw) {
  const keys = { ...PSYCHIC_KEYS };
  for (const [action, value] of Object.entries(raw || {}))
    if (Object.hasOwn(keys, action) && PSYCHIC_KEY_CHOICES.includes(value))
      keys[action] = value;
  return new Set(Object.values(keys)).size === Object.keys(keys).length
    ? keys
    : { ...PSYCHIC_KEYS };
}
export function psychicEmotion(game, player, mood, amount) {
  const s = player.psychic;
  if (
    !s ||
    !Object.hasOwn(PSYCHIC_EMOTIONS, mood) ||
    !psychicEnabled(game) ||
    s.active ||
    s.rest
  )
    return;
  s.pressure = bound(s.pressure + amount * (1 - s.stability * 0.0025), 100);
  s.mood = mood;
}
export function psychicDamage(game, amount, cause, source, forced = false) {
  const p = game.player,
    s = p.psychic;
  if (
    !s ||
    !psychicEnabled(game) ||
    forced ||
    /void|starvation|drowning/i.test(cause)
  )
    return amount;
  const spec = PSYCHIC_DISCIPLINES[s.discipline];
  if (s.reinforce) amount *= 0.8;
  if (s.guard > 0 && s.energy > 0 && source) {
    const dx = source.x - p.x,
      dz = source.z - p.z;
    const facing = dx * -Math.sin(p.yaw) + dz * -Math.cos(p.yaw);
    if (s.omni || facing > Math.hypot(dx, dz) * 0.37) {
      const limit = spec.protection * (s.active ? 1.4 : 1);
      const blocked = Math.min(amount * 0.86, s.energy / (2.8 / limit));
      amount -= blocked;
      if (s.redGuard && s.discipline === "toichiro")
        s.reserve = bound(s.reserve + blocked * 2.4, 100);
      s.energy = Math.max(0, s.energy - blocked * (2.8 / limit));
      s.guardFlash = 7;
      if (s.energy < 1) s.guard = 0;
      psychicEmotion(game, p, "compassion", blocked * 2);
    }
  }
  if (s.dodge > 0 && source) amount *= 0.5;
  if (amount > 0)
    psychicEmotion(
      game,
      p,
      p.health - amount < 5 ? "resignation" : "rage",
      amount * 3,
    );
  return amount;
}
export const psychicTransformLength = {
  hundred: 340,
  unknown: 280,
  borrowed: 320,
  overload: 125,
};

export function psychicVisual(raw) {
  if (!raw || !Object.hasOwn(PSYCHIC_DISCIPLINES, raw.discipline)) return null;
  return {
    discipline: raw.discipline,
    guard: bound(raw.guard, 110),
    flight: raw.flight === true,
    reinforce: raw.reinforce === true,
    halo: bound(raw.guardFlash ?? raw.halo, 7),
    redGuard: raw.redGuard === true && raw.guard > 0,
    charge: bound(raw.charge, 28),
    gesture: bound(raw.gesture, 16),
    bend: bound(raw.bend, 88),
    move: Object.hasOwn(PSYCHIC_ABILITIES, raw.vfx ?? raw.move)
      ? (raw.vfx ?? raw.move)
      : null,
    chargingMove: Object.hasOwn(
      PSYCHIC_ABILITIES,
      raw.chargingAbility ?? raw.chargingMove,
    )
      ? (raw.chargingAbility ?? raw.chargingMove)
      : null,
    active:
      ["hundred", "unknown", "borrowed", "overload"].includes(
        raw.active?.kind,
      ) && Object.hasOwn(PSYCHIC_EMOTIONS, raw.active?.mood)
        ? {
            kind: raw.active.kind,
            mood: raw.active.mood,
            ticks: bound(
              raw.active.ticks,
              psychicTransformLength[raw.active.kind],
            ),
          }
        : null,
  };
}
