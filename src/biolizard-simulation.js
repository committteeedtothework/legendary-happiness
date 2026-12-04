// Isolated Adventure 2 inspired encounter. No Overworld entities or inventory.
export const BIO = Object.freeze({
  health: 6,
  inner: 22,
  outer: 33,
  jump: 12,
  gravity: 27,
});
export const BIO_ENERGY = Object.freeze({
  charge: 0.72,
  interval: 2.2,
  speed: 22,
  turnRate: 5.5,
  mouthRadius: 23,
  startRadius: 18,
  endRadius: 40,
  highY: 3.05,
  highRadius: 1.9,
  lowY: 1.08,
  lowRadius: 1.08,
});
export const BIO_SLIDE = Object.freeze({
  duration: 1.15,
  cooldown: 0.18,
  speed: 16,
  endSpeed: 8,
  height: 0.64,
});
export function biolizardEnergyProfile(high) {
  return high
    ? { y: BIO_ENERGY.highY, radius: BIO_ENERGY.highRadius }
    : { y: BIO_ENERGY.lowY, radius: BIO_ENERGY.lowRadius };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const angleDelta = (a, b) =>
  Math.atan2(Math.sin(a - b), Math.cos(a - b));
const emit = (s, type, extra = {}) => s.events.push({ type, ...extra });
export function biolizardSession() {
  return {
    schema: 1,
    time: 0,
    stage: "intro",
    age: 0,
    hp: BIO.health,
    rings: 30,
    bossYaw: 0,
    cycle: 0,
    shot: 0,
    invulnerable: 0,
    action: "idle",
    actionAge: 0,
    player: {
      angle: 0,
      radius: 28,
      x: 0,
      y: 0,
      z: 28,
      vy: 0,
      speed: 0,
      yaw: Math.PI,
    },
    slide: null,
    slideCooldown: 0,
    volley: null,
    projectiles: [],
    eggs: [],
    scattered: [],
    collected: [],
    events: [],
    previous: {},
    hits: 0,
    damage: 0,
    rail: null,
    homing: null,
    returnReady: false,
  };
}
function stage(s, value) {
  s.stage = value;
  s.age = 0;
  s.shot = 0;
  s.volley = null;
  s.slide = null;
  emit(s, "stage", { stage: value });
}
export function weakPoint(s) {
  return {
    x: Math.sin(s.bossYaw) * -1,
    y: 8.6,
    z: Math.cos(s.bossYaw) * -1,
    kind: "core",
  };
}
export function railStart(s) {
  return {
    x: Math.sin(s.bossYaw) * 23,
    y: 1.4,
    z: Math.cos(s.bossYaw) * 23,
    kind: "rail",
  };
}
export function biolizardRailPoint(s, t) {
  const x = Math.sin(Math.PI * t) * 4.8,
    z = 23 - 24 * t,
    y = 1.4 + 7.6 * t,
    a = s.bossYaw;
  return {
    x: x * Math.cos(a) + z * Math.sin(a),
    y,
    z: z * Math.cos(a) - x * Math.sin(a),
  };
}
export function biolizardTargets(s) {
  const p = s.player;
  const targets =
    s.stage === "exposed"
      ? [railStart(s)]
      : ["eggs", "gravity"].includes(s.stage)
        ? s.eggs.filter((e) => !e.used).map((e) => ({ ...e, kind: "egg" }))
        : [];
  if (["exposed", "eggs", "gravity"].includes(s.stage))
    targets.push(weakPoint(s));
  return targets
    .filter((t) => {
      const distance = Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z);
      if (t.kind === "core")
        return (
          !s.rail &&
          (s.stage === "exposed" ? p.y > 6 : p.y > 5) &&
          distance < 14
        );
      if (t.kind === "rail") return !s.rail && p.y > 0.2 && distance < 8;
      return !s.rail && p.y > 0.2 && distance < 14 && t.y > p.y - 0.4;
    })
    .sort((a, b) =>
      a.kind === "core"
        ? -1
        : b.kind === "core"
          ? 1
          : Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z) -
            Math.hypot(b.x - p.x, b.y - p.y, b.z - p.z),
    );
}
function startEggs(s, gravity = false) {
  stage(s, gravity ? "gravity" : "eggs");
  s.eggs = [];
  for (let path = 0; path < 6; path++)
    for (let i = 0; i < 3; i++) {
      const angle = (path * Math.PI) / 3 + s.bossYaw,
        r = 21 - i * 5.4;
      s.eggs.push({
        id: path * 3 + i,
        x: Math.sin(angle) * r,
        y: 2.5 + i * 2.45,
        z: Math.cos(angle) * r,
        used: false,
      });
    }
  if (gravity) {
    s.player.y = Math.max(2.8, s.player.y);
    s.player.vy = 1;
  }
}
export function hurtBiolizardPlayer(s, cause) {
  if (
    s.invulnerable > 0 ||
    ["intro", "victory", "defeat", "hit"].includes(s.stage) ||
    s.homing ||
    s.rail
  )
    return false;
  s.slide = null;
  s.damage++;
  s.invulnerable = 2.1;
  s.action = "hurt";
  s.actionAge = 0;
  if (!s.rings) {
    stage(s, "defeat");
    emit(s, "defeat");
    return true;
  }
  const lost = Math.min(20, s.rings);
  s.rings = 0;
  s.scattered = Array.from({ length: lost }, (_, i) => ({
    angle: s.player.angle + (i - lost / 2) * 0.025,
    radius: clamp(s.player.radius + Math.sin(i * 2.4) * 2, 23, 32),
    age: 0,
  }));
  emit(s, "damage", { cause });
  return true;
}
function coreHit(s) {
  s.hp = Math.max(0, s.hp - 1);
  s.hits++;
  s.projectiles = [];
  s.eggs = [];
  s.rail = null;
  s.homing = null;
  s.player.radius = 28;
  s.player.x = Math.sin(s.player.angle) * 28;
  s.player.z = Math.cos(s.player.angle) * 28;
  s.player.y = 1.8;
  s.player.vy = 5;
  s.invulnerable = 2.5;
  stage(s, s.hp ? "hit" : "victory");
  emit(s, "boss-hit");
}
function mouthProjectile(s) {
  const a = s.bossYaw,
    x = Math.sin(a) * BIO_ENERGY.mouthRadius,
    z = Math.cos(a) * BIO_ENERGY.mouthRadius,
    yaw = Math.atan2(s.player.x - x, s.player.z - z),
    speed = BIO_ENERGY.speed + (6 - s.hp) * 0.4;
  s.projectiles.push({
    kind: "mouth",
    x,
    z,
    y: BIO_ENERGY.highY,
    vx: Math.sin(yaw) * speed,
    vz: Math.cos(yaw) * speed,
    age: 0,
    high: true,
    speed,
    volleyId: s.shot,
    passed: false,
    passAge: 0,
  });
  s.shot++;
  emit(s, "shot", { high: true });
}
function projectile(s) {
  const angle = s.player.angle;
  s.projectiles.push({
    x: Math.sin(s.bossYaw) * 18,
    z: Math.cos(s.bossYaw) * 18,
    y: s.shot % 2 ? 1.9 : 0.6,
    vx: 0,
    vz: 0,
    age: 0,
    high: !!(s.shot % 2),
  });
  const q = s.projectiles.at(-1),
    d = Math.hypot(s.player.x - q.x, s.player.z - q.z) || 1,
    speed = 13 + (6 - s.hp) * 1.2;
  q.vx = ((s.player.x - q.x) / d) * speed;
  q.vz = ((s.player.z - q.z) / d) * speed;
  q.targetAngle = angle;
  s.shot++;
  emit(s, "shot", { high: q.high });
}
export function latchedBiolizardInput(s, input, presses) {
  const result = { ...input };
  for (const action of ["jump", "attack", "slide"])
    if (presses.delete(action)) {
      s.previous[action] = false;
      result[action] = true;
    }
  return result;
}
export function stepBiolizard(s, input = {}, dt = 1 / 60) {
  if (!Number.isFinite(dt) || dt <= 0 || dt > 0.1) return;
  s.events = [];
  const fresh = (k) => !!input[k] && !s.previous[k];
  const jump = fresh("jump"),
    slidePressed = fresh("slide"),
    attack = fresh("attack"),
    p = s.player;
  s.previous = {
    jump: !!input.jump,
    attack: !!input.attack,
    slide: !!input.slide,
  };
  if (["victory", "defeat"].includes(s.stage)) {
    s.age += dt;
    s.returnReady = s.stage === "victory" && s.age > 2.5;
    return;
  }
  s.time += dt;
  s.age += dt;
  s.actionAge += dt;
  s.slideCooldown = Math.max(0, (s.slideCooldown || 0) - dt);
  s.invulnerable = Math.max(0, s.invulnerable - dt);
  if (s.stage === "intro") {
    if (s.age > 3.5) stage(s, "chase");
    return;
  }
  if (s.stage === "hit") {
    if (s.age > 1.7) {
      s.cycle++;
      stage(s, s.hp === 1 ? "gravity" : "chase");
      if (s.hp === 1) startEggs(s, true);
    }
    return;
  }
  if (s.homing) {
    const h = s.homing;
    h.age += dt;
    const t = clamp(h.age / 0.24, 0, 1),
      a = t * t * (3 - 2 * t);
    for (const k of ["x", "y", "z"])
      p[k] = h.from[k] + (h.to[k] - h.from[k]) * a;
    s.action = "homing";
    if (t >= 1) {
      s.homing = null;
      p.angle = Math.atan2(p.x, p.z);
      p.radius = Math.hypot(p.x, p.z);
      if (h.to.kind === "core") coreHit(s);
      else if (h.to.kind === "rail") {
        s.rail = { age: 0, from: { x: p.x, y: p.y, z: p.z } };
        emit(s, "grind");
      } else {
        const egg = s.eggs.find((e) => e.id === h.to.id);
        if (egg) egg.used = true;
        p.vy = 7.5;
        emit(s, "egg");
      }
    }
    return;
  }
  if (s.rail) {
    s.rail.age += dt;
    const t = clamp(s.rail.age / 1.15, 0, 1),
      pos = biolizardRailPoint(s, t),
      next = biolizardRailPoint(s, Math.min(1, t + 0.01));
    Object.assign(p, pos);
    p.yaw = Math.atan2(next.x - pos.x, next.z - pos.z);
    s.action = "grind";
    if (t >= 1) {
      s.rail = null;
      p.angle = Math.atan2(p.x, p.z);
      p.radius = Math.hypot(p.x, p.z);
      p.vy = 4.5;
      emit(s, "launch");
    }
    return;
  }
  const airborne = p.y > 0.08;
  if ((attack || (jump && airborne)) && !s.homing) {
    const target = biolizardTargets(s)[0];
    if (target) {
      s.homing = { age: 0, from: { x: p.x, y: p.y, z: p.z }, to: target };
      s.action = "homing";
      s.actionAge = 0;
      emit(s, "homing");
      return;
    }
  }
  if (jump && !airborne && (!s.slide || s.slide.age > 0.22)) {
    s.slide = null;
    p.vy = BIO.jump;
    s.action = "jump";
    s.actionAge = 0;
    emit(s, "jump");
  }
  const previousRadius = p.radius,
    previousX = p.x,
    previousZ = p.z;
  let mx = clamp(Number(input.x) || 0, -1, 1),
    my = clamp(Number(input.y) || 0, -1, 1),
    n = Math.max(1, Math.hypot(mx, my));
  if (
    slidePressed &&
    !airborne &&
    !jump &&
    !s.slide &&
    !s.slideCooldown &&
    (s.action !== "hurt" || s.actionAge > 0.5)
  ) {
    const yaw =
      mx || my
        ? Math.atan2(
            mx * Math.cos(p.angle) - my * Math.sin(p.angle),
            -mx * Math.sin(p.angle) - my * Math.cos(p.angle),
          )
        : p.yaw;
    s.slide = { age: 0, yaw, speed: Math.max(BIO_SLIDE.speed, p.speed) };
    s.actionAge = 0;
    emit(s, "slide");
  }
  if (s.slide && s.slide.age >= BIO_SLIDE.duration) {
    s.slide = null;
    s.slideCooldown = BIO_SLIDE.cooldown;
  }
  let speed = input.boost ? 19 : 12;
  if (s.slide) {
    const d = s.slide;
    d.age += dt;
    // Preserve entry momentum, allow a small deliberate steer, and coast out.
    if (mx || my) {
      const wanted = Math.atan2(
        mx * Math.cos(p.angle) - my * Math.sin(p.angle),
        -mx * Math.sin(p.angle) - my * Math.cos(p.angle),
      );
      d.yaw += clamp(angleDelta(wanted, d.yaw), -dt * 1.4, dt * 1.4);
    }
    mx =
      Math.sin(d.yaw) * Math.cos(p.angle) - Math.cos(d.yaw) * Math.sin(p.angle);
    my =
      -Math.sin(d.yaw) * Math.sin(p.angle) -
      Math.cos(d.yaw) * Math.cos(p.angle);
    n = 1;
    speed =
      d.speed +
      (BIO_SLIDE.endSpeed - d.speed) * Math.min(1, d.age / BIO_SLIDE.duration);
    p.speed = speed;
    p.yaw = d.yaw;
  } else
    p.speed += (Math.hypot(mx, my) * speed - p.speed) * Math.min(1, dt * 10);
  p.angle += (((mx / n) * speed) / Math.max(10, p.radius)) * dt;
  const inner =
    s.stage === "gravity"
      ? 9
      : airborne && ["eggs", "exposed"].includes(s.stage)
        ? 0.5
        : BIO.inner;
  p.radius = clamp(p.radius - (my / n) * speed * dt, inner, BIO.outer);
  p.x = Math.sin(p.angle) * p.radius;
  p.z = Math.cos(p.angle) * p.radius;
  if (s.stage === "gravity") {
    p.vy += (input.jump ? 5 : 1.3) * dt;
    p.vy = clamp(p.vy - 1.2 * dt, -1.8, 2.5);
    p.y = clamp(p.y + p.vy * dt, 2.8, 11);
  } else {
    p.y = Math.max(0, p.y + p.vy * dt);
    p.vy -= BIO.gravity * dt;
    if (p.y === 0) p.vy = 0;
  }
  if (mx || my)
    p.yaw = Math.atan2(
      mx * Math.cos(p.angle) - my * Math.sin(p.angle),
      -mx * Math.sin(p.angle) - my * Math.cos(p.angle),
    );
  if (s.action !== "hurt" || s.actionAge > 0.5)
    s.action =
      p.y > 0.15 ? "jump" : s.slide ? "slide" : p.speed > 1 ? "skate" : "idle";
  if (s.stage === "chase") {
    s.bossYaw += clamp(
      angleDelta(p.angle, s.bossYaw),
      -dt * (0.42 + (6 - s.hp) * 0.04),
      dt * (0.42 + (6 - s.hp) * 0.04),
    );
    const head = Math.abs(angleDelta(p.angle, s.bossYaw)),
      tail = Math.abs(angleDelta(p.angle, s.bossYaw + Math.PI));
    if (
      (head < 0.16 || tail < 0.14) &&
      p.radius < 29 &&
      p.y < 2.7 &&
      s.age > 1.5
    )
      hurtBiolizardPlayer(s, head < tail ? "mouth" : "tail");
    if (s.age > 9.5 - (6 - s.hp) * 0.45)
      stage(s, s.hp < 6 ? "barrage" : "exposed");
  } else if (s.stage === "barrage") {
    const count = s.hp <= 3 ? 5 : 4;
    if (
      !s.volley &&
      !s.projectiles.length &&
      s.shot < count &&
      s.age >= 0.7 + s.shot * BIO_ENERGY.interval
    ) {
      s.volley = { high: true, age: 0, angle: s.bossYaw };
      emit(s, "charge", { high: s.volley.high });
    }
    if (s.volley) {
      s.volley.age += dt;
      if (s.volley.age >= BIO_ENERGY.charge) {
        mouthProjectile(s);
        s.volley = null;
      }
    }
    if (s.shot >= count && !s.volley && !s.projectiles.length) {
      if (s.hp <= 3) startEggs(s);
      else stage(s, "exposed");
    }
  } else if (s.stage === "exposed" && s.age > 13) stage(s, "chase");
  else if (s.stage === "eggs" && s.age > 20) {
    s.eggs = [];
    stage(s, "chase");
  } else if (s.stage === "gravity") {
    if (s.age > 0.9 + s.shot * 1.3) projectile(s);
    if (s.age > 30) {
      startEggs(s, true);
      s.shot = 0;
    }
  }
  for (const q of s.projectiles) {
    const previousWaveRadius = q.ringRadius;
    q.age += dt;
    if (q.kind === "mouth") {
      const oldX = q.x,
        oldZ = q.z;
      if (!q.passed) {
        const wanted = Math.atan2(p.x - q.x, p.z - q.z),
          yaw = Math.atan2(q.vx, q.vz),
          turned =
            yaw +
            clamp(
              angleDelta(wanted, yaw),
              -BIO_ENERGY.turnRate * dt,
              BIO_ENERGY.turnRate * dt,
            );
        q.vx = Math.sin(turned) * q.speed;
        q.vz = Math.cos(turned) * q.speed;
      } else q.passAge += dt;
      q.x += q.vx * dt;
      q.z += q.vz * dt;
      const rx = oldX - previousX,
        rz = oldZ - previousZ,
        dx = q.x - p.x - rx,
        dz = q.z - p.z - rz,
        t = clamp(-(rx * dx + rz * dz) / (dx * dx + dz * dz || 1), 0, 1),
        closest = Math.hypot(rx + dx * t, rz + dz * t),
        height = s.slide && p.y < 0.12 ? BIO_SLIDE.height : 1.8;
      if (closest < BIO_ENERGY.highRadius + 0.34) {
        q.passed = true;
        if (
          p.y + height > q.y - BIO_ENERGY.highRadius &&
          p.y + 0.04 < q.y + BIO_ENERGY.highRadius
        )
          hurtBiolizardPlayer(s, "energy");
      }
    } else if (q.kind === "pulse") {
      const profile = biolizardEnergyProfile(q.high),
        thickness = profile.radius + 0.34;
      q.ringRadius = BIO_ENERGY.startRadius + q.speed * q.age;
      const before = previousRadius - previousWaveRadius,
        after = p.radius - q.ringRadius;
      const crossing =
        Math.min(before, after) <= thickness &&
        Math.max(before, after) >= -thickness;
      const height = s.slide && p.y < 0.12 ? BIO_SLIDE.height : 1.8;
      if (
        crossing &&
        p.y + height > profile.y - profile.radius &&
        p.y + 0.04 < profile.y + profile.radius
      )
        hurtBiolizardPlayer(s, "energy");
    } else {
      // Old checkpoints and the airborne finale retain their aimed bolts.
      q.x += q.vx * dt;
      q.z += q.vz * dt;
      if (
        Math.hypot(q.x - p.x, q.z - p.z) < 1.5 &&
        Math.abs(q.y - (p.y + (s.slide ? 0.35 : 0.9))) < (s.slide ? 0.4 : 1.05)
      )
        hurtBiolizardPlayer(s, "energy");
    }
  }
  s.projectiles = s.projectiles.filter((q) =>
    q.kind === "mouth"
      ? q.age < 4 && (!q.passed || q.passAge < 0.9) && Math.hypot(q.x, q.z) < 48
      : q.kind === "pulse"
        ? q.ringRadius < BIO_ENERGY.endRadius
        : q.age < 5 && Math.hypot(q.x, q.z) < 42,
  );
  // The two narrow water channels divide the circular walkway.
  const channel = Math.min(
    Math.abs(angleDelta(p.angle, Math.PI / 2)),
    Math.abs(angleDelta(p.angle, -Math.PI / 2)),
  );
  if (channel < 0.032 && p.y < 0.25 && s.stage !== "gravity") {
    hurtBiolizardPlayer(s, "water");
    p.y = 0.6;
    p.vy = 7;
  }
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16,
      r = 31;
    if (
      !s.collected.includes(i) &&
      Math.hypot(p.x - Math.sin(a) * r, p.z - Math.cos(a) * r) < 1.5 &&
      p.y < 1.5
    ) {
      s.collected.push(i);
      s.rings++;
      emit(s, "ring");
    }
  }
  s.scattered = s.scattered.filter((r) => {
    r.age += dt;
    if (
      r.age > 0.6 &&
      p.y < 1.8 &&
      Math.hypot(
        p.x - Math.sin(r.angle) * r.radius,
        p.z - Math.cos(r.angle) * r.radius,
      ) < 1.8
    ) {
      s.rings++;
      emit(s, "ring");
      return false;
    }
    return r.age < 8;
  });
}
// Reject malformed records wholesale; a bad arena checkpoint cannot damage a world.
export function restoreBiolizardSession(data) {
  if (!data || data.schema !== 1) return null;
  try {
    const s = JSON.parse(JSON.stringify(data));
    if (
      ![
        "intro",
        "chase",
        "barrage",
        "exposed",
        "eggs",
        "gravity",
        "hit",
        "victory",
        "defeat",
      ].includes(s.stage)
    )
      return null;
    if (
      !Number.isInteger(s.hp) ||
      s.hp < 0 ||
      s.hp > 6 ||
      !Number.isInteger(s.rings) ||
      s.rings < 0 ||
      s.rings > 999
    )
      return null;
    if ((s.stage === "victory") !== (s.hp === 0)) return null;
    for (const k of ["cycle", "shot", "hits", "damage"])
      if (!Number.isInteger(s[k]) || s[k] < 0 || s[k] > 1e6) return null;
    if (
      !["idle", "jump", "skate", "slide", "homing", "grind", "hurt"].includes(
        s.action,
      )
    )
      return null;
    for (const n of [
      s.time,
      s.age,
      s.bossYaw,
      s.invulnerable,
      s.actionAge,
      s.player?.x,
      s.player?.y,
      s.player?.z,
      s.player?.vy,
      s.player?.angle,
      s.player?.radius,
      s.player?.yaw,
      s.player?.speed,
    ])
      if (!Number.isFinite(n) || Math.abs(n) > 1e7) return null;
    if (
      Math.hypot(s.player.x, s.player.z) > 40 ||
      s.player.y < 0 ||
      s.player.y > 16
    )
      return null;
    for (const k of ["projectiles", "eggs", "scattered", "collected"])
      if (!Array.isArray(s[k]) || s[k].length > 100) return null;
    for (const q of [...s.projectiles, ...s.eggs])
      if (
        ![q.x, q.y, q.z].every(Number.isFinite) ||
        Math.hypot(q.x, q.z) > 65 ||
        q.y < 0 ||
        q.y > 20
      )
        return null;
    for (const q of s.projectiles)
      if (
        ![q.vx, q.vz, q.age].every(Number.isFinite) ||
        Math.hypot(q.vx, q.vz) > 100 ||
        q.age < 0 ||
        q.age > 6
      )
        return null;
    if (s.volley == null) s.volley = null;
    else if (
      typeof s.volley.high !== "boolean" ||
      !Number.isFinite(s.volley.age) ||
      s.volley.age < 0 ||
      s.volley.age > 0.85 ||
      !Number.isFinite(s.volley.angle)
    )
      return null;
    for (const q of s.projectiles) {
      if (q.kind != null && !["pulse", "mouth"].includes(q.kind)) return null;
      if (
        q.kind === "mouth" &&
        (q.high !== true ||
          !Number.isFinite(q.speed) ||
          q.speed < 18 ||
          q.speed > 28 ||
          typeof q.passed !== "boolean" ||
          !Number.isFinite(q.passAge) ||
          q.passAge < 0 ||
          q.passAge > 1 ||
          !Number.isInteger(q.volleyId) ||
          q.volleyId < 0)
      )
        return null;
      if (
        q.kind === "pulse" &&
        (typeof q.high !== "boolean" ||
          !Number.isFinite(q.speed) ||
          q.speed < 16 ||
          q.speed > 26 ||
          !Number.isFinite(q.ringRadius) ||
          q.ringRadius < BIO_ENERGY.startRadius ||
          q.ringRadius > BIO_ENERGY.endRadius ||
          !Number.isInteger(q.volleyId) ||
          q.volleyId < 0 ||
          Math.abs(q.ringRadius - (BIO_ENERGY.startRadius + q.speed * q.age)) >
            0.01)
      )
        return null;
    }
    for (const e of s.eggs)
      if (
        !Number.isInteger(e.id) ||
        e.id < 0 ||
        e.id > 17 ||
        typeof e.used !== "boolean"
      )
        return null;
    for (const r of s.scattered)
      if (
        ![r.angle, r.radius, r.age].every(Number.isFinite) ||
        r.radius < 20 ||
        r.radius > 34 ||
        r.age < 0 ||
        r.age > 9
      )
        return null;
    if (s.collected.some((n) => !Number.isInteger(n) || n < 0 || n > 31))
      return null;
    s.collected = [...new Set(s.collected)];
    s.invulnerable = Math.max(0, Math.min(2.5, s.invulnerable));
    if (
      s.rail &&
      (!Number.isFinite(s.rail.age) ||
        ![s.rail.from?.x, s.rail.from?.y, s.rail.from?.z].every(
          Number.isFinite,
        ))
    )
      return null;
    if (
      s.homing &&
      (!Number.isFinite(s.homing.age) ||
        ![
          s.homing.from?.x,
          s.homing.from?.y,
          s.homing.from?.z,
          s.homing.to?.x,
          s.homing.to?.y,
          s.homing.to?.z,
        ].every(Number.isFinite) ||
        !["core", "rail", "egg"].includes(s.homing.to.kind))
    )
      return null;
    if (s.slide == null) s.slide = null;
    else if (
      ![s.slide.age, s.slide.yaw, s.slide.speed].every(Number.isFinite) ||
      s.slide.age < 0 ||
      s.slide.age > BIO_SLIDE.duration + 0.1 ||
      s.slide.speed < 0 ||
      s.slide.speed > 30
    )
      return null;
    s.slideCooldown ??= 0;
    if (
      !Number.isFinite(s.slideCooldown) ||
      s.slideCooldown < 0 ||
      s.slideCooldown > BIO_SLIDE.cooldown
    )
      return null;
    // Convert old annular-wave checkpoints into one ball at their current front.
    for (const q of s.projectiles)
      if (q.kind === "pulse") {
        const a = s.player.angle;
        q.kind = "mouth";
        q.x = Math.sin(a) * q.ringRadius;
        q.z = Math.cos(a) * q.ringRadius;
        q.y = BIO_ENERGY.highY;
        q.high = true;
        q.vx = Math.sin(a) * q.speed;
        q.vz = Math.cos(a) * q.speed;
        q.passed = q.ringRadius > s.player.radius;
        q.passAge = 0;
        delete q.ringRadius;
      }
    if (s.volley) s.volley.high = true;
    s.events = [];
    s.previous = {};
    return s;
  } catch {
    return null;
  }
}
