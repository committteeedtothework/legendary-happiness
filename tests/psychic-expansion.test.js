import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { B, MOB_INFO } from "../src/data.js";
import { createPlayer } from "../src/physics.js";
import { normalizeWorldRules } from "../src/world-rules.js";
import {
  newPsychic,
  normalizePsychic,
  psychicDamage,
} from "../src/psychic-state.js";
import { usePsychicAction, tickPsychic } from "../src/psychic-combat.js";
import { PSYCHIC_CASES, PSYCHIC_DISCIPLINES } from "../src/psychic-data.js";
import {
  startPsychicCase,
  recordPsychicDefeat,
  tickPsychicEnemy,
} from "../src/psychic-world.js";
import { damageEntity } from "../src/simulation.js";
import { tickHostileProjectiles } from "../src/hostile-combat.js";
import { SKINS, skinPreview } from "../src/skins.js";
import { decodeWardrobe } from "../src/wardrobe-png.js";
import { skinPartTexture } from "../src/skin-art.js";
import { Multiplayer } from "../src/multiplayer.js";

function fixture() {
  const chunks = new Map();
  for (let x = -4; x <= 4; x++)
    for (let z = -4; z <= 4; z++) chunks.set(`${x},${z}`, {});
  const edits = new Map();
  const world = {
    seedInt: 2,
    era: "present",
    chunks,
    protectedAreas: [],
    settlements: {},
    terrain: () => ({ h: 64 }),
    get(x, y, z) {
      return (
        edits.get(`${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`) ??
        (y < 65 ? B.stone : B.air)
      );
    },
    solid(x, y, z) {
      return !!this.get(x, y, z);
    },
    raycast(origin, vector, range) {
      for (let n = 0; n <= range; n += 0.05)
        if (
          this.solid(
            origin.x + vector.x * n,
            origin.y + vector.y * n,
            origin.z + vector.z * n,
          )
        )
          return { distance: n, id: B.stone };
      return null;
    },
  };
  return {
    edits,
    dimension: "overworld",
    mode: "survival",
    difficulty: "normal",
    tickCount: 0,
    player: createPlayer({ x: 0.5, y: 65, z: 0.5 }),
    rules: normalizeWorldRules({ psychicContent: true }),
    world,
    entities: [],
    drops: [],
    hostileProjectiles: [],
    settings: { particles: "minimal", renderDistance: 6 },
    ui: { toast() {}, updateHotbar() {} },
    inventory: { held: null, equipment: [] },
    damage(amount) {
      this.player.health -= amount;
    },
  };
}
const enemy = (overrides = {}) => ({
  id: "target",
  type: "wandering_spirit",
  hp: 24,
  maxHp: 24,
  x: 0.5,
  y: 65,
  z: -4,
  vx: 0,
  vy: 0,
  vz: 0,
  ...overrides,
});
const spend = (g, id) => {
  assert.ok(usePsychicAction(g, { action: "select", id }, damageEntity));
  return usePsychicAction(g, { action: "quick" }, damageEntity);
};
const step = (g, n = 1) => {
  for (let i = 0; i < n; i++) {
    g.tickCount++;
    tickPsychic(g, damageEntity);
  }
};

test("fourteen wardrobe outfits have distinct art and outfit selection never unlocks psychic abilities", () => {
  const ids = Object.keys(SKINS).filter(
    (id) => SKINS[id].collection === "Mob Psycho 100",
  );
  assert.equal(ids.length, 14);
  assert.equal(new Set(ids.map(skinPreview)).size, 14);
  assert.equal(
    new Set(
      ids.map((id) =>
        createHash("sha256")
          .update(skinPartTexture(id, "head").image.data)
          .update(skinPartTexture(id, "body").image.data)
          .digest("hex"),
      ),
    ).size,
    14,
  );
  const g = fixture();
  g.settings.skin = "mob_unknown";
  assert.equal(g.player.psychic, undefined);
});

test("legacy worlds opt in and saved progression sanitizes invalid values and transient powers", () => {
  assert.equal(normalizeWorldRules({}).psychicContent, false);
  const g = fixture();
  g.rules.psychicContent = false;
  assert.equal(usePsychicAction(g, { action: "consult" }, damageEntity), false);
  const old = {
    version: 1,
    stage: 3,
    discipline: "mob",
    flight: true,
    pressure: 85,
    stability: 30,
    energy: 950,
    mastery: { blast: 8, fake: 54 },
  };
  const copy = createPlayer(g.player, { psychic: old }).psychic;
  assert.equal(copy.stage, 3);
  assert.equal(copy.pressure, 85);
  assert.equal(copy.stability, 30);
  assert.equal(copy.flight, undefined);
  assert.equal(copy.energy, 60);
  assert.ok(copy.unlocked.includes("teru"));
  assert.deepEqual(copy.mastery, { blast: 8 });
});

test("charged blast uses swept simulation, spends once, cannot cross walls or hit a friendly", () => {
  const g = fixture();
  const foe = enemy({ hp: 60, maxHp: 60 });
  const friendly = enemy({ id: "dog", type: "wolf", z: -2, hp: 20 });
  g.entities.push(friendly, foe);
  assert.ok(usePsychicAction(g, { action: "consult" }, damageEntity));
  g.player.pitch = -0.18;
  assert.ok(
    usePsychicAction(g, { action: "press", charge: 1000 }, damageEntity),
  );
  step(g, 28);
  assert.ok(usePsychicAction(g, { action: "release" }, damageEntity));
  assert.equal(usePsychicAction(g, { action: "release" }, damageEntity), false);
  assert.equal(g.hostileProjectiles.length, 1);
  for (let i = 0; i < 8; i++) tickHostileProjectiles(g, damageEntity);
  assert.ok(foe.hp < 48);
  assert.equal(friendly.hp, 20);
  step(g, 15);
  for (let y = 65; y < 68; y++) g.edits.set(`0,${y},-3`, B.stone);
  const previous = foe.hp;
  assert.ok(spend(g, "blast"));
  for (let i = 0; i < 8; i++) tickHostileProjectiles(g, damageEntity);
  assert.equal(foe.hp, previous);
});

test("directional shields spend energy, high stress awakens, and exhaustion clears flight", () => {
  const g = fixture();
  const p = g.player;
  p.psychic = newPsychic();
  const s = p.psychic;
  assert.ok(spend(g, "barrier"));
  assert.equal(psychicDamage(g, 5, "test", { x: 0.5, z: 5 }), 5);
  const energy = s.energy;
  assert.ok(psychicDamage(g, 5, "test", { x: 0.5, z: -5 }) < 5);
  assert.ok(s.energy < energy);
  s.pressure = 100;
  s.stability = 35;
  p.health = 4;
  step(g);
  assert.equal(s.active.kind, "unknown");
  s.active.ticks = 1;
  s.flight = true;
  step(g);
  assert.equal(s.active, null);
  assert.equal(s.flight, false);
  assert.ok(s.rest > 0 && s.energy <= 10);
});

test("all cases spawn distinct opponents and only an assigned defeat advances its ledger", () => {
  const g = fixture(),
    player = g.player;
  player.psychic = newPsychic();
  for (const spec of PSYCHIC_CASES) {
    assert.ok(startPsychicCase(g));
    const s = player.psychic;
    const target = g.entities.find((e) => e.id === s.mission);
    assert.equal(target.type, spec.foe);
    const stage = s.stage;
    recordPsychicDefeat(g, { ...target, id: "unassigned" });
    assert.equal(s.stage, stage);
    target.hp = target.maxHp * 0.22;
    const phase = tickPsychicEnemy(g, target, damageEntity);
    assert.equal(phase, true);
    if (MOB_INFO[spec.foe].boss) {
      assert.equal(target.psiPhase, 3);
      assert.ok(target.psiWindup > 0);
    }
    damageEntity(g, target, 1000, { kind: "exorcism", knockback: 0 });
    assert.equal(s.stage, stage + 1);
    assert.equal(s.mission, null);
    if (spec.unlock) assert.ok(s.unlocked.includes(spec.unlock));
  }
  assert.equal(
    player.psychic.unlocked.length,
    Object.keys(PSYCHIC_DISCIPLINES).length,
  );
  assert.equal(startPsychicCase(g), false);
});

test("host ignores forged loadouts, charge and damage and uses server-side action state", () => {
  const g = fixture();
  const peer = {
    id: "peer",
    context: g,
    player: g.player,
    lastSeq: 0,
    lastPose: performance.now(),
  };
  const output = [];
  const transport = {
    peers: new Map([[peer.id, peer]]),
    send: (msg) => output.push(msg),
    sendPrivate() {},
  };
  const command = (seq, action, extra = {}) =>
    Multiplayer.prototype.executePsychic.call(transport, {
      id: peer.id,
      seq,
      payload: { system: "psychic", action, ...extra },
    });
  command(1, "consult");
  command(2, "discipline", { id: "toichiro", xp: 9000 });
  assert.equal(g.player.psychic.discipline, "mob");
  assert.equal(output.at(-1).ok, false);
  command(3, "quick", { charge: 1, damage: 9000 });
  assert.ok(g.hostileProjectiles[0].damage < 10);
  command(3, "quick");
  assert.equal(g.hostileProjectiles.length, 1);
});

test("legacy PNG outfit references are bounded, deterministic, and use the same imported texture strip", () => {
  const data = new Uint8Array(64 * 32 * 4).fill(255);
  const registry = {};
  const clean = decodeWardrobe(
    {
      imports: [
        {
          id: "custom-12345678",
          height: 32,
          name: "A skin",
          slim: true,
          data: btoa(String.fromCharCode(...data)),
        },
        { id: "__proto__", height: 64, data: "" },
      ],
    },
    registry,
  );
  assert.equal(clean.imports.length, 1);
  assert.equal(clean.imports[0].slim, false);
  assert.equal(registry["custom-12345678"].pixels.length, data.length);
});

test("Creative practice shares the encounter menu and removes only its own projectiles", async () => {
  const { summonEncounter, endEncounter } =
    await import("../src/encounter-catalog.js");
  const g = fixture();
  g.active = true;
  g.save = async () => {};
  assert.equal(summonEncounter(g, "mogami_spirit").ok, false);
  g.mode = "creative";
  assert.equal(summonEncounter(g, "mogami_spirit").ok, true);
  assert.equal(summonEncounter(g, "mogami_spirit").ok, false);
  const [boss] = g.entities;
  assert.equal(boss.type, "mogami_spirit");
  g.hostileProjectiles.push({ source: boss.id }, { source: "other" });
  assert.equal((await endEncounter(g, boss.type)).saved, true);
  assert.deepEqual(g.entities, []);
  assert.deepEqual(g.hostileProjectiles, [{ source: "other" }]);
});

test("natural spirits despawn outside active areas and existing encounter actors resist psychic control", () => {
  const g = fixture();
  g.tickCount = 40;
  const spirit = enemy({ x: 250, psiNatural: true });
  assert.ok(tickPsychicEnemy(g, spirit, damageEntity));
  assert.equal(spirit.hp, 0);
  g.player.psychic = newPsychic();
  g.player.pitch = -0.15;
  const guardian = enemy({ type: "devin_guardian", encounter: "devin-temple" });
  const attack = enemy({ id: "zombie", type: "zombie", z: -6 });
  g.entities.push(guardian, attack);
  assert.ok(spend(g, "grip"));
  assert.deepEqual(g.player.psychic.held, [attack.id]);
  assert.equal(guardian.psychicStun, undefined);
});

test("direct casts share the moveset, keep separate cooldowns, and release only their own charge", () => {
  const g = fixture();
  const s = (g.player.psychic = newPsychic());
  const cast = (action, id) =>
    usePsychicAction(g, { action, id }, damageEntity);
  assert.ok(cast("press", "barrier"));
  step(g, 7);
  assert.equal(cast("press", "blast"), false);
  assert.equal(cast("release", "blast"), false);
  assert.equal(s.chargingAbility, "barrier");
  assert.ok(cast("release", "barrier"));
  assert.ok(s.guard > 0 && s.cooldowns.barrier > 0);
  assert.ok(cast("quick", "detect"));
  assert.ok(s.detect > 0 && s.cooldowns.detect > 0);
  assert.deepEqual(Object.keys(s.cooldowns), ["barrier", "detect"]);
  assert.equal(s.selected, "blast");
  assert.equal(cast("quick", "umbrella"), false);
  assert.ok(cast("press", "flight"));
  assert.ok(cast("cancel-charge"));
  assert.equal(s.chargingAbility, null);
  assert.equal(cast("release", "flight"), false);
  assert.ok(s.guard > 0);
});
