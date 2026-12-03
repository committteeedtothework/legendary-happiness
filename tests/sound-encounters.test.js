import { soundEncounterAuthorized } from "./helpers/sound-encounters-authorized.js";
import { World } from "../src/world.js";
import { Inventory } from "../src/inventory.js";
import { createPlayer } from "../src/physics.js";
import { endState } from "../src/end-runtime.js";
import { beginTitanTrial, activeTrial } from "../src/rift-trial.js";
import { createEntity } from "../src/simulation.js";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { foleySamples } from "../src/foley.js";
import { effectSamples, EFFECT_PROFILES } from "../src/effects-audio.js";
import {
  ENCOUNTERS,
  encounterUnavailable,
  summonEncounter,
} from "../src/encounter-catalog.js";

const materials = [
  "wood",
  "stone",
  "grass",
  "sand",
  "glass",
  "cloth",
  "snow",
  "metal",
  "water",
];
test("material actions remain distinct, deterministic, bounded and smooth at supported sample rates", () => {
  for (const rate of [22050, 44100, 48000]) {
    for (const family of materials) {
      const signatures = new Set();
      for (const action of ["step", "land", "mine", "place", "break"]) {
        const samples = foleySamples(family, rate, 0, action);
        assert.equal(Math.abs(samples[0]), 0);
        assert.equal(Math.abs(samples.at(-1)), 0);
        assert.ok(samples.some((v) => Math.abs(v) > 0.01));
        let jump = 0;
        for (let i = 1; i < samples.length; i++) {
          assert.ok(Number.isFinite(samples[i]) && Math.abs(samples[i]) < 0.93);
          jump = Math.max(jump, Math.abs(samples[i] - samples[i - 1]));
        }
        assert.ok(
          jump < 0.48,
          `${family} ${action} ${rate} discontinuity ${jump}`,
        );
        assert.deepEqual(samples, foleySamples(family, rate, 0, action));
        assert.notDeepEqual(samples, foleySamples(family, rate, 1, action));
        signatures.add(samples.slice(100, 200).join(","));
      }
      assert.equal(signatures.size, 5);
    }
  }
});
test("material textures retain clear high-frequency detail", () => {
  const minimumPresence = {
    wood: 0.12,
    stone: 0.2,
    grass: 0.5,
    sand: 0.45,
    cloth: 0.25,
    water: 0.4,
  };
  for (const [family, minimum] of Object.entries(minimumPresence)) {
    const samples = foleySamples(family, 48000);
    let energy = 0,
      detail = 0;
    for (let i = 1; i < samples.length; i++) {
      energy += samples[i] ** 2;
      detail += (samples[i] - samples[i - 1]) ** 2;
    }
    assert.ok(Math.sqrt(detail / energy) > minimum, family);
  }
});
test("effects retain headroom and fade fully to silence without clipping at native rates", () => {
  for (const rate of [22050, 48000])
    for (const key of Object.keys(EFFECT_PROFILES)) {
      const samples = effectSamples(key, rate);
      assert.equal(Math.abs(samples[0]), 0);
      assert.equal(Math.abs(samples.at(-1)), 0);
      assert.ok(
        samples.every((v) => Number.isFinite(v) && Math.abs(v) <= 0.751),
        key,
      );
    }
});
function game() {
  return {
    active: true,
    dimension: "overworld",
    world: { generationVersion: 16, settlements: {} },
    player: { health: 20 },
    entities: [],
    giganto: {},
  };
}
test("every encounter has one catalog identity and guests cannot mutate world encounters", () => {
  assert.equal(new Set(ENCOUNTERS.map((e) => e.id)).size, ENCOUNTERS.length);
  for (const entry of ENCOUNTERS) {
    assert.equal(typeof entry.summon, "function");
    const g = game();
    g.multiplayer = { isGuest: true };
    const before = JSON.stringify(g);
    assert.match(encounterUnavailable(g, entry), /host/);
    assert.equal(summonEncounter(g, entry.id).ok, false);
    assert.equal(JSON.stringify(g), before);
  }
});
test("menus refuse overlapping encounters, dead players and unknown entries", () => {
  const g = game(),
    entry = ENCOUNTERS[0];
  g.giganto.pending = true;
  assert.match(encounterUnavailable(g, entry), /current encounter/);
  g.giganto.pending = false;
  g.player.verityDance = { phase: "dance" };
  assert.match(encounterUnavailable(g, entry), /current encounter/);
  delete g.player.verityDance;
  g.player.health = 0;
  assert.match(encounterUnavailable(g, entry), /Respawn/);
  assert.equal(summonEncounter(g, "missing").ok, false);
});
test("future catalog registrations are immediately available to menu dispatch", () => {
  let called = 0;
  const entry = {
    id: "test-future",
    name: "Future Encounter",
    summon: () => ++called,
  };
  ENCOUNTERS.push(entry);
  try {
    assert.equal(encounterUnavailable(game(), entry), "");
    assert.equal(summonEncounter(game(), entry.id).ok, true);
    assert.equal(called, 1);
  } finally {
    ENCOUNTERS.pop();
  }
});

test("sound and summon changes preserve supplied media, save storage, world generation and combat simulations", () => {
  const baseline = JSON.parse(
    readFileSync(
      new URL(
        "../reference/sound-encounters-preserved-2.25.1.json",
        import.meta.url,
      ),
    ),
  );
  assert.ok(Object.keys(baseline).length > 500);
  for (const [name, hash] of Object.entries(baseline)) {
    if (soundEncounterAuthorized.has(name)) continue;
    let bytes = readFileSync(new URL("../" + name, import.meta.url));
    if (name === "src/data.js")
      bytes = Buffer.from(
        bytes.toString().replace(/VERSION = "[^"]+"/, 'VERSION = "2.25.1"'),
      );
    assert.equal(createHash("sha256").update(bytes).digest("hex"), hash, name);
  }
});

function encounterGame(dimension = "overworld") {
  const world = new World("Wildflower", {}, dimension);
  return {
    active: true,
    running: true,
    dimension,
    world,
    mode: "creative",
    difficulty: "normal",
    player: createPlayer({ x: 10.5, y: 200, z: 10.5 }),
    inventory: new Inventory(),
    entities: [],
    drops: [],
    realms: {},
    spawn: { x: 10.5, y: 200, z: 10.5 },
    tickCount: 1,
    time: 6000,
    elapsed: 1,
    settings: { renderDistance: 2 },
    renderer: { setWorld() {}, loadAround() {} },
    ui: { announce() {}, toast() {}, updateHotbar() {} },
    audio: { tone() {} },
    save: async () => {},
  };
}
test("manual DRAGOON summons retain the kill ledger and cannot duplicate an active boss", () => {
  const g = encounterGame("end");
  const state = endState(g.world);
  state.defeated = true;
  state.kills = 3;
  assert.equal(summonEncounter(g, "dragoon").ok, true);
  const boss = g.entities.find((e) => e.type === "dragoon");
  boss.hp = 73;
  assert.equal(summonEncounter(g, "dragoon").ok, true);
  assert.equal(g.entities.filter((e) => e.type === "dragoon").length, 1);
  assert.equal(boss.hp, 73);
  assert.equal(state.kills, 3);
});
test("manual Mad Titan entry supports Creative while natural trial rules and saved progress remain intact", () => {
  const g = encounterGame();
  g.world.settlements["matthew-incursion"] = {
    x: 0,
    y: 200,
    z: 0,
    phase: "battle",
    age: 180,
    created: [],
    defeated: [0],
  };
  assert.equal(beginTitanTrial(g, createEntity), false);
  assert.equal(summonEncounter(g, "mad-titan").ok, true);
  assert.equal(g.dimension, "cinderwild");
  assert.equal(activeTrial(g).phase, "active");
  assert.equal(g.entities.filter((e) => e.type === "mad_titan").length, 1);
  assert.deepEqual(
    g.realms.overworld.world.settlements["matthew-incursion"].defeated,
    [0],
  );
  assert.equal(summonEncounter(g, "mad-titan").ok, false);
});
