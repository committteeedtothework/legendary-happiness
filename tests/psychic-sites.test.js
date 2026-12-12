import test from "node:test";
import assert from "node:assert/strict";
import { B } from "../src/data.js";
import { createPlayer } from "../src/physics.js";
import { World } from "../src/world.js";
import { hash } from "../src/random.js";
import { normalizeWorldRules } from "../src/world-rules.js";
import { psychicSiteLayout } from "../src/psychic-site-layouts.js";
import {
  discoverPsychicSite,
  officeConsultant,
  targetsPsychicOffice,
  tickPsychicOffice,
} from "../src/psychic-sites.js";

function game(seed = "DCSMCRAFT") {
  const world = new World(seed);
  const spawn = world.findSpawn();
  const cx = Math.floor(spawn.x / 16),
    cz = Math.floor(spawn.z / 16);
  for (let z = -2; z <= 2; z++)
    for (let x = -2; x <= 2; x++) world.ensure(cx + x, cz + z);
  return {
    world,
    player: createPlayer(spawn),
    dimension: "overworld",
    entities: [],
    rules: normalizeWorldRules({ psychicContent: true }),
    tickCount: 0,
  };
}
function findOffice(g) {
  for (let tick = 0; tick < 960; tick += 80) {
    g.tickCount = tick;
    const office = tickPsychicOffice(g);
    if (office) return office;
  }
  return null;
}

test("the office generates on suitable loaded terrain and its blocks and interaction survive reload", () => {
  const g = game();
  const chunks = g.world.chunks.size;
  const office = findOffice(g);
  assert.ok(office);
  assert.equal(g.world.chunks.size, chunks);
  assert.equal(g.world.get(office.x, office.y, office.z + 1), B.bookshelf);
  assert.equal(g.world.get(office.x, office.y + 1, office.z - 3), B.air);
  const record = structuredClone(g.world.settlements);
  g.world = new World(g.world.seed, g.world.exportEdits());
  g.world.settlements = record;
  Object.assign(g.player, {
    x: office.x + 0.5,
    y: office.y,
    z: office.z - 1.75,
    yaw: Math.PI,
    pitch: -0.08,
  });
  assert.equal(
    officeConsultant(g),
    null,
    "a visit must not force-load a chunk",
  );
  g.world.ensure(Math.floor(office.x / 16), Math.floor(office.z / 16));
  assert.equal(officeConsultant(g)?.type, "psychic_reigen");
  assert.equal(targetsPsychicOffice(g), true);
  g.world.set(office.x, office.y + 1, office.z, B.stone);
  assert.equal(
    targetsPsychicOffice(g),
    false,
    "the consultant cannot be reached through a wall",
  );
  g.world.set(office.x, office.y, office.z + 1, B.air);
  assert.equal(officeConsultant(g), null);
  const edits = g.world.edits.size;
  assert.equal(findOffice(g), null);
  assert.equal(g.world.edits.size, edits);
  assert.equal(g.world.get(office.x, office.y, office.z + 1), B.air);
});

test("legacy opt-out, guests, protected areas, and player-cleared space block site writes", () => {
  const original = game();
  const first = findOffice(original);
  assert.ok(first);
  const g = game();
  g.rules = normalizeWorldRules({});
  assert.equal(findOffice(g), null);
  g.rules.psychicContent = true;
  g.rules.psychicSites = false;
  assert.equal(findOffice(g), null);
  g.rules.psychicSites = true;
  g.multiplayer = { isGuest: true };
  assert.equal(findOffice(g), null);
  assert.equal(g.world.edits.size, 0);
  g.multiplayer = null;
  g.world.protectedAreas = [{ x: first.x, z: first.z, radius: 12 }];
  const next = findOffice(g);
  if (next) assert.ok(Math.hypot(next.x - first.x, next.z - first.z) >= 12);
  assert.equal(g.world.get(first.x, first.y, first.z + 1), B.air);

  const edited = game();
  edited.world.set(first.x, first.y, first.z + 1, B.stone);
  edited.world.set(first.x, first.y, first.z + 1, B.air);
  const alternate = findOffice(edited);
  if (alternate) assert.ok(alternate.x !== first.x || alternate.z !== first.z);
  assert.equal(edited.world.get(first.x, first.y, first.z + 1), B.air);
});

test("regional sites use the seed, respect frequency and stay in one chunk", () => {
  const g = game();
  const office = findOffice(g);
  assert.ok(office);
  const openWorld = game();
  let region = 0;
  while (hash(region, 922, 2, openWorld.world.seedInt) < 0.65) region++;
  const signal = { id: `${region},2`, x: office.x + 0.5, z: office.z + 0.5 };
  assert.equal(discoverPsychicSite(openWorld, signal), null);
  openWorld.rules.frequentPsychicSites = true;
  const before = openWorld.world.chunks.size;
  const site = discoverPsychicSite(openWorld, signal);
  assert.ok(site);
  assert.ok(["haunting", "claw", "shrine"].includes(site.kind));
  assert.equal(openWorld.world.chunks.size, before);
  assert.equal(discoverPsychicSite(openWorld, signal), site);
  const second = game();
  second.rules.frequentPsychicSites = true;
  assert.deepEqual(discoverPsychicSite(second, signal), site);
  for (const kind of ["office", "haunting", "claw", "shrine"]) {
    const layout = psychicSiteLayout(kind, 42);
    assert.ok(layout.length >= 100);
    assert.ok(
      layout.every(
        (b) =>
          Number.isInteger(b.id) &&
          Math.abs(b.x) <= 5 &&
          Math.abs(b.z) <= 5 &&
          b.y >= -1 &&
          b.y <= 8,
      ),
    );
  }
});
