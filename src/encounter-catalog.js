import {
  ENCOUNTER_ENDINGS,
  encounterEndUnavailable,
  resumeGuardSite,
} from "./encounter-end.js";
export { encounterEndUnavailable } from "./encounter-end.js";
import { summonVerity, danceLocked } from "./verity-simulation.js";
import { beginInvasion, invasionState } from "./invasion.js";
import { activeTrial, beginTitanTrial } from "./rift-trial.js";
import { enterEnd, summonDragon, safeEndTeleport } from "./end-runtime.js";
import { createEntity } from "./simulation.js";
import { relicSite, templeGuardiansDefeated } from "./relic.js";
import { populateEncounters } from "./encounters.js";
import { nearbyCinderSites } from "./cinderworld.js";
import { INFERNAL_KINDS } from "./infernal-world.js";
import { nearbyEndCities, tickEndCities } from "./end-cities.js";
import { ensurePalm, seekPalmSite, addPalmSite } from "./devils-palm.js";
import { findCaveFloor } from "./cave-life.js";

import { PSYCHIC_MOBS } from "./psychic-data.js";
import { psychicPracticeUnavailable, summonPsychicPractice } from "./psychic-world.js";

// Add each new encounter here. The menu and dispatch share these definitions.
export const ENCOUNTERS = [
  ...Object.entries(PSYCHIC_MOBS).filter(([, spec]) => spec.boss).map(([type, spec]) => ({
    id: type,
    name: spec.name,
    dimension: "overworld",
    description: "Practice this psychic boss in Creative.",
    unavailable: (g) => psychicPracticeUnavailable(g, type),
    summon: (g) => summonPsychicPractice(g, type),
  })),
  {
    id: "biolizard",
    name: "Biolizard · Shadow",
    dimension: "overworld",
    description: "Open a Rift in Time and Space Anomaly to a separate arena.",
    unavailable: (g) =>
      g.multiplayer?.connected
        ? "Available in singleplayer."
        : g.biolizard?.collapse
          ? "Resume play to let the rift close."
          : "",
    summon: (g) => g.biolizard?.summonRift() || false,
  },
  {
    id: "giganto",
    name: "Giganto",
    dimension: "overworld",
    description: "Summon a nearby Titan portal.",
    summon: (g) => g.giganto.summonPortal("giganto"),
  },
  {
    id: "wyvern",
    name: "Wyvern",
    dimension: "overworld",
    description: "Summon a nearby Wyvern portal.",
    summon: (g) => g.giganto.summonPortal("wyvern"),
  },
  {
    id: "lord-verity",
    name: "Lord Verity",
    dimension: "overworld",
    description: "Begin the dance on clear, level ground.",
    summon: summonVerity,
  },
  {
    id: "dragoon",
    name: "DRAGOON",
    description: "Travel to The End and summon its boss.",
    unavailable: (g) =>
      !["overworld", "end"].includes(g.dimension)
        ? "Return to the Overworld or The End."
        : "",
    summon(g) {
      if (g.dimension === "overworld" && !enterEnd(g)) return false;
      if (g.entities.some((e) => e.type === "dragoon" && e.hp > 0)) return true;
      return summonDragon(g);
    },
  },
  {
    id: "incursion",
    name: "Matthew's Incursion",
    dimension: "overworld",
    description: "Open a fissure and challenge its four defenders.",
    unavailable: (g) =>
      invasionState(g.world)?.phase &&
      !["waiting", "ended"].includes(invasionState(g.world).phase)
        ? "This world already has an incursion."
        : "",
    summon: beginInvasion,
  },
  {
    id: "mad-titan",
    name: "A Mad Titan",
    dimension: "overworld",
    description: "Enter the Cinderworld trial. Defeat the Titan to return.",
    unavailable: (g) =>
      g.multiplayer?.connected
        ? "Available in singleplayer."
        : invasionState(g.world)?.trial &&
            invasionState(g.world).trial.phase !== "cancelled"
          ? "This world already has a Titan trial."
          : "",
    summon(g) {
      const state = invasionState(g.world);
      if ((!state || state.phase === "waiting") && !beginInvasion(g))
        return false;
      return beginTitanTrial(g, createEntity, { summoned: true });
    },
  },
  {
    id: "devin-temple",
    name: "Devin Temple Guardians",
    dimension: "overworld",
    description: "Travel to the temple and face its Guardians.",
    unavailable: (g) =>
      g.world.generationVersion < 7
        ? "This older world has no Guardian temple."
        : templeGuardiansDefeated(g)
          ? "The Guardians are already defeated in this world."
          : "",
    summon(g) {
      const site = relicSite(g.world);
      resumeGuardSite(g, "devin-temple");
      if (!site || !visitSite(g, { ...site, z: site.z + 20 })) return false;
      populateEncounters(g, createEntity);
      return true;
    },
  },
  ...Object.entries(INFERNAL_KINDS).map(([kind, info]) => ({
    id: kind,
    name: info.name,
    dimension: "cinderwild",
    description: "Travel to a guarded vault and face its defenders.",
    unavailable: (g) =>
      g.world.generationVersion < 11
        ? "This older world has no infernal vaults."
        : "",
    summon(g) {
      const site = nearestSite(
        g,
        nearbyCinderSites(g.world, g.player.x, g.player.z, 5000).filter(
          (s) =>
            s.kind === kind &&
            (g.world.settlements[s.id]?.defeated?.length || 0) < 6,
        ),
      );
      if (!site || !visitSite(g, site)) return false;
      resumeGuardSite(g, site.id);
      populateEncounters(g, createEntity);
      return true;
    },
  })),
  {
    id: "end-city",
    name: "End City",
    dimension: "end",
    description: "Travel to an outer island city and its Shulkers.",
    summon(g) {
      const site = nearestSite(
        g,
        nearbyEndCities(g.world, g.player.x, g.player.z, 2200),
      );
      if (!site || !visitSite(g, site)) return false;
      if (g.world.endgame?.cityPaused)
        delete g.world.endgame.cityPaused[site.id];
      tickEndCities(g, { createEntity });
      return true;
    },
  },
  {
    id: "devils-palm",
    name: "Devil's Palm",
    dimension: "overworld",
    description: "Travel to a Palm to begin its Stand trial.",
    summon(g) {
      const state = ensurePalm(g.world);
      let site = state.sites.find((s) => s.phase === "active");
      if (!site) {
        site = seekPalmSite(g, 128);
        if (!site) return false;
        addPalmSite(g, site);
      }
      return visitSite(g, site);
    },
  },
  {
    id: "watcher",
    name: "The Watcher",
    dimension: "overworld",
    description: "Summon the cave visitor in a nearby dark passage.",
    unavailable: (g) =>
      g.entities.some((e) => e.type === "watcher" && e.hp > 0)
        ? "The Watcher is already present."
        : "",
    summon(g) {
      if (g.entities.length >= 256) return false;
      for (let i = 0; i < 12; i++) {
        const angle = (i * Math.PI) / 6;
        const position = findCaveFloor(
          g.world,
          g.player.x + Math.cos(angle) * 8,
          g.player.z + Math.sin(angle) * 8,
          g.player.y,
          "watcher",
        );
        if (!position) continue;
        const entity = createEntity(
          g,
          "watcher",
          position.x - 0.5,
          position.z - 0.5,
        );
        Object.assign(entity, position, { persistent: true });
        g.entities.push(entity);
        return true;
      }
      return false;
    },
  },
];
for (const entry of ENCOUNTERS)
  Object.assign(entry, ENCOUNTER_ENDINGS[entry.id]);
function nearestSite(g, sites) {
  return sites.sort(
    (a, b) =>
      Math.hypot(a.x - g.player.x, a.z - g.player.z) -
      Math.hypot(b.x - g.player.x, b.z - g.player.z),
  )[0];
}
function visitSite(g, site) {
  const cx = Math.floor(site.x / 16),
    cz = Math.floor(site.z / 16);
  for (let dx = -1; dx <= 1; dx++)
    for (let dz = -1; dz <= 1; dz++) g.world.ensure(cx + dx, cz + dz);
  let position;
  for (const [dx, dz] of [
    [0, 0],
    [4, 0],
    [-4, 0],
    [0, 4],
    [0, -4],
    [8, 0],
    [0, 8],
  ]) {
    position = safeEndTeleport(g.world, site.x + dx, site.y + 1, site.z + dz);
    if (position) break;
  }
  if (!position) return false;
  Object.assign(g.player, position, {
    vx: 0,
    vy: 0,
    vz: 0,
    fallStart: position.y,
    onGround: true,
    flying: false,
  });
  g.sprintInput?.reset();
  g.renderer?.loadAround?.(position.x, position.z, 2, 5);
  return true;
}
export function encounterUnavailable(g, entry) {
  if (!g.active || !g.world) return "Open a world first.";
  if (
    g.multiplayer?.isGuest ||
    (g.multiplayer?.connected && g.multiplayer.game && g.multiplayer.game !== g)
  )
    return "The world host can summon encounters.";
  if (g.player.health <= 0) return "Respawn first.";
  if (
    g.giganto?.active ||
    g.giganto?.pending ||
    g.biolizard?.active ||
    g.biolizard?.pending ||
    activeTrial(g) ||
    danceLocked(g.player)
  )
    return "Finish the current encounter first.";
  if (entry.dimension && entry.dimension !== g.dimension)
    return `Travel to ${entry.dimension === "cinderwild" ? "Cinderworld" : entry.dimension === "end" ? "The End" : "the Overworld"} first.`;
  return entry.unavailable?.(g) || "";
}
export function summonEncounter(g, id) {
  const entry = ENCOUNTERS.find((e) => e.id === id);
  if (!entry) return { ok: false, message: "Unknown encounter." };
  const reason = encounterUnavailable(g, entry);
  if (reason) return { ok: false, message: reason };
  const ok = !!entry.summon(g);
  return {
    ok,
    message: ok
      ? `${entry.name} ready.`
      : "No safe encounter site was found. Try open, level ground or move closer to the encounter’s region.",
  };
}

export async function endEncounter(g, id) {
  const entry = ENCOUNTERS.find((e) => e.id === id);
  if (!entry) return { ok: false, message: "Unknown encounter." };
  const reason = encounterEndUnavailable(g, entry);
  if (reason) return { ok: false, message: reason };
  const ok = await entry.end(g);
  if (!ok)
    return {
      ok: false,
      message: "The encounter could not be ended. Try again.",
    };
  g.resetControls?.();
  try {
    await g.save();
    return { ok: true, saved: true, message: entry.name + " ended." };
  } catch (error) {
    return {
      ok: true,
      saved: false,
      message:
        entry.name +
        " ended, but could not be saved. Use Save World to retry. " +
        error.message,
    };
  }
}
