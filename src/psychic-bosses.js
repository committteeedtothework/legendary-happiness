import { damagePlayer } from "./coop-players.js";
import { fireHostileProjectile } from "./hostile-combat.js";
import { moveBody } from "./physics.js";
import { PSYCHIC_MOBS } from "./psychic-data.js";
import { protectedPoint, standVisible } from "./stand-abilities.js";
import { weatherColumnLoaded } from "./weather-spatial.js";

const attack = (name, hint, ticks, damage, recovery) => ({
  name,
  hint,
  ticks,
  damage,
  recovery,
});
export const PSYCHIC_BOSS_ATTACKS = {
  haunt: attack("Haunting Echo", "Move out of the violet circle", 27, 4.5, 31),
  cross: attack(
    "Mirage Cross",
    "Dodge into a gap between the lines",
    31,
    6,
    34,
  ),
  void: attack(
    "Hollow Spiral",
    "Escape the circle before it closes",
    37,
    7,
    40,
  ),
  drive: attack(
    "Redline Charge",
    "Step to either side of the charge",
    24,
    6,
    37,
  ),
  barrage: attack(
    "Maximum Output",
    "Get behind cover or weave between bolts",
    25,
    0,
    28,
  ),
  meltdown: attack(
    "Core Meltdown",
    "Get clear of the ring around Suzuki",
    36,
    8,
    49,
  ),
  tendrils: attack(
    "Divine Roots",
    "Step between the green root paths",
    30,
    5,
    29,
  ),
  pollen: attack("Pollen Bloom", "Leave the gold circles", 32, 5.5, 32),
  harvest: attack(
    "Golden Harvest",
    "Stay between the roots and clear of the bloom",
    37,
    7,
    42,
  ),
};

export const PSYCHIC_BOSSES = {
  mogami_spirit: {
    field: "Mindscape",
    phases: ["The Echo", "Fractured Reality", "Hollow Spiral"],
    cycles: [
      ["haunt", "haunt"],
      ["cross", "haunt"],
      ["void", "cross", "haunt"],
    ],
    transition: "cross",
    orbit: -0.13,
    range: 8.5,
  },
  toichiro_overload: {
    field: "Claw Overload",
    phases: ["Stored Power", "Maximum Output", "Meltdown"],
    cycles: [
      ["drive", "barrage"],
      ["barrage", "drive", "drive"],
      ["meltdown", "drive", "barrage"],
    ],
    transition: "barrage",
    orbit: 0.025,
    range: 6.8,
  },
  divine_dimple: {
    field: "Divine Tree",
    phases: ["The Root", "Golden Bloom", "The Harvest"],
    cycles: [
      ["tendrils", "pollen"],
      ["pollen", "tendrils", "pollen"],
      ["harvest", "tendrils", "pollen"],
    ],
    transition: "harvest",
    orbit: 0,
    range: 7.5,
  },
};

const position = ({ x, y, z }) => ({ x, y, z });
const level = (p) => ({ x: p.x, y: p.y + 0.85, z: p.z });
const gap = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
const circle = (p, radius) => ({ ...position(p), radius });
const lane = (p, yaw, length, width) => ({
  ...position(p),
  yaw,
  length,
  width,
});
const facing = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

export function bossZoneContains(zone, player) {
  if (Math.abs(player.y - zone.y) > 2.4) return false;
  const dx = player.x - zone.x;
  const dz = player.z - zone.z;
  if (zone.radius !== undefined) return dx ** 2 + dz ** 2 <= zone.radius ** 2;
  const sine = Math.sin(zone.yaw);
  const cosine = Math.cos(zone.yaw);
  const along = dx * sine + dz * cosine;
  return (
    along >= 0 &&
    along <= zone.length &&
    Math.abs(dx * cosine - dz * sine) <= zone.width / 2
  );
}

function plan(boss, target, move) {
  const at = position(target);
  const bearing = facing(boss, at);
  const ground = { x: boss.x, y: target.y, z: boss.z };
  switch (move) {
    case "haunt":
      return [circle(at, 2.35)];
    case "void":
      return [circle(at, 4.0)];
    case "cross":
      return Array.from({ length: 4 }, (_, i) =>
        lane(at, bearing + Math.PI * (i / 2 + 0.25), 5.8, 1.15),
      );
    case "drive":
      return [lane(ground, bearing, Math.min(13, gap(boss, target) + 2), 2.1)];
    case "meltdown":
      return [circle(ground, 6.8)];
    case "tendrils":
    case "harvest": {
      const size = move === "harvest" ? 5 : 3;
      const zones = Array.from({ length: size }, (_, i) =>
        lane(ground, bearing + (i - Math.floor(size / 2)) * 0.67, 12, 1.15),
      );
      if (move === "harvest") zones.push(circle(at, 2.45));
      return zones;
    }
    case "pollen":
      return [
        circle(at, 2.25),
        ...[-1, 1].map((side) =>
          circle(
            {
              ...at,
              x: at.x + side * Math.cos(bearing) * 3.7,
              z: at.z - side * Math.sin(bearing) * 3.7,
            },
            1.55,
          ),
        ),
      ];
    default:
      return [];
  }
}

function advanceDrive(game, boss, remaining) {
  const spec = PSYCHIC_MOBS[boss.type];
  const route = boss.psiZones[0];
  const pace = Math.min(1.06, Math.max(0, remaining));
  const step = pace / 6;
  const dx = Math.sin(route.yaw) * step;
  const dz = Math.cos(route.yaw) * step;
  for (let i = 0; i < 6; i++) {
    const previous = position(boss);
    const next = { x: boss.x + dx, z: boss.z + dz };
    if (
      !weatherColumnLoaded(game.world, next.x, next.z) ||
      protectedPoint(game, next)
    )
      break;
    moveBody(game.world, boss, dx, -0.035, dz, spec.height, spec.width, 0.35);
    if (gap(previous, boss) < step * 0.5) break;
  }
}
function strike(game, boss, players, move, zones = boss.psiZones) {
  const attack = PSYCHIC_BOSS_ATTACKS[move];
  if (move === "barrage") {
    const angles =
      boss.psiPhase === 3 ? [-0.43, -0.22, 0, 0.22, 0.43] : [-0.24, 0, 0.24];
    for (const angle of angles)
      fireHostileProjectile(game, boss, boss.psiAim, angle, true);
    return;
  }
  const scale =
    game.difficulty === "hard" ? 1.18 : game.difficulty === "easy" ? 0.72 : 1;
  for (const player of players) {
    if (
      protectedPoint(game, player) ||
      !zones.some((zone) => bossZoneContains(zone, player))
    )
      continue;
    const source = move === "drive" ? zones[0] : boss;
    if (!standVisible(game.world, level(source), level(player))) continue;
    if (move === "drive") {
      const key =
        game.multiplayer?.peerForPlayer?.(player)?.id ||
        player.psychicId ||
        "host";
      if (boss.psiDriveHits.includes(key)) continue;
      boss.psiDriveHits.push(key);
    }
    damagePlayer(game, player, attack.damage * scale, attack.name, source);
    const force = move === "void" ? -3.4 : move === "meltdown" ? 5 : 2;
    const apart = Math.max(0.3, gap(player, source));
    player.vx += ((player.x - source.x) / apart) * force;
    player.vz += ((player.z - source.z) / apart) * force;
    if (boss.type === "divine_dimple")
      player.vy = Math.max(player.vy || 0, 3.4);
  }
}

export function tickPsychicBoss(game, boss, target, team, distance) {
  const profile = PSYCHIC_BOSSES[boss.type];
  if (!target) {
    boss.psiWindup = 0;
    boss.psiStrike = 0;
    boss.psiZones = [];
    boss.psiDrive = 0;
    boss.psiFieldHome = null;
    return;
  }
  const spec = PSYCHIC_MOBS[boss.type];
  const ratio = boss.hp / boss.maxHp;
  const phase = ratio < 0.29 ? 3 : ratio < 0.66 ? 2 : 1;
  const facingTarget = facing(boss, target);
  boss.psiStrike = Math.max(0, (boss.psiStrike || 0) - 1);
  if (
    boss.psiStrike &&
    boss.psiPattern === "drive" &&
    boss.psiDrive > 0 &&
    boss.psiZones?.[0]
  ) {
    const before = position(boss);
    advanceDrive(game, boss, boss.psiDrive);
    const moved = gap(before, boss);
    boss.psiDrive = moved > 0.04 ? Math.max(0, boss.psiDrive - moved) : 0;
    if (moved > 0.04)
      strike(game, boss, team, "drive", [
        lane(before, boss.psiZones[0].yaw, moved + 0.5, boss.psiZones[0].width),
      ]);
    return;
  }
  if (
    boss.psiWindup > 0 &&
    PSYCHIC_BOSS_ATTACKS[boss.psiPattern] &&
    boss.psiAim &&
    Array.isArray(boss.psiZones)
  ) {
    if (--boss.psiWindup) return;
    if (boss.psiPattern === "drive") {
      boss.psiDrive = boss.psiZones[0].length;
      boss.psiDriveHits = [];
    } else strike(game, boss, team, boss.psiPattern);
    boss.psiCooldown = PSYCHIC_BOSS_ATTACKS[boss.psiPattern].recovery;
    boss.psiStrike = 15;
    return;
  }
  boss.psiWindup = 0;
  const transition = phase > (boss.psiPhase || 1);
  const sequence = profile.cycles[phase - 1];
  boss.psiCooldown ??= 0;
  const canSee = standVisible(game.world, level(boss), level(target));
  if (
    !boss.psiStrike &&
    (transition || --boss.psiCooldown <= 0) &&
    distance <= 16 &&
    Math.abs(target.y - boss.y) < 3.4 &&
    canSee
  ) {
    boss.psiPhase = phase;
    boss.psiCycle = (boss.psiCycle || 0) + 1;
    boss.psiPattern = transition
      ? profile.transition
      : sequence[(boss.psiCycle - 1) % sequence.length];
    boss.psiAim = position(target);
    boss.psiZones = plan(boss, target, boss.psiPattern);
    boss.psiFieldHome ||= position(boss);
    boss.psiWindup = PSYCHIC_BOSS_ATTACKS[boss.psiPattern].ticks;
    boss.psiDuration = boss.psiWindup;
    boss.yaw = -Math.PI + facingTarget;
    boss.speed = 0;
    return;
  }
  if (boss.psiStrike) return;
  boss.yaw = -Math.PI + facingTarget;
  const advance =
    !canSee || distance > profile.range + 0.7
      ? 0.13
      : distance < profile.range - 1
        ? -0.07
        : 0;
  const side = Math.sin(boss.age * 0.048) * profile.orbit;
  const hover =
    boss.type === "mogami_spirit" ? 0.55 + Math.sin(boss.age * 0.09) * 0.36 : 0;
  const dx = Math.sin(facingTarget) * advance + Math.cos(facingTarget) * side;
  const dz = Math.cos(facingTarget) * advance - Math.sin(facingTarget) * side;
  const dy = hover
    ? Math.max(-0.12, Math.min(0.1, target.y + hover - boss.y))
    : -0.13;
  if (
    weatherColumnLoaded(game.world, boss.x + dx, boss.z + dz) &&
    !protectedPoint(game, { x: boss.x + dx, z: boss.z + dz })
  )
    moveBody(game.world, boss, dx, dy, dz, spec.height, spec.width, 0.55);
  boss.speed = Math.hypot(dx, dz) * 20;
}
