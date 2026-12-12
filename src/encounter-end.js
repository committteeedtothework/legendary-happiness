import { disposeTitanObject } from "./giganto-models.js";
import { VERITY, clearVerityDance } from "./verity-simulation.js";
import { INVASION } from "./invasion.js";
import { activeTrial, endTitanTrial } from "./rift-trial.js";
import { palmContexts } from "./devils-palm.js";
import { invalidatePalm } from "./palm-terrain.js";
import { INFERNAL_KINDS } from "./infernal-world.js";
import { PSYCHIC_MOBS } from "./psychic-data.js";
import { activePsychicBoss, endPsychicBoss } from "./psychic-world.js";
const alive = (e) => e.hp > 0;
const entities = (g) => g.entities || [];
const record = (g, key) => g.world?.settlements?.[key];
function nearest(g, items) {
  return items.sort(
    (a, b) =>
      Math.hypot(a.x - g.player.x, a.z - g.player.z) -
      Math.hypot(b.x - g.player.x, b.z - g.player.z),
  )[0];
}
function removeActors(g, predicate) {
  const removed = entities(g).filter(predicate),
    ids = new Set(
      removed.map((e) => e.id).filter((id) => typeof id === "string"),
    );
  g.entities = entities(g).filter((e) => !predicate(e));
  g.hostileProjectiles = (g.hostileProjectiles || []).filter(
    (q) => !ids.has(q.owner) && !ids.has(q.source?.id) && !ids.has(q.sourceId),
  );
  return removed;
}
function titanRecord(g, id) {
  const a = g.giganto;
  if (!a) return null;
  if (a.active) return (a.session?.titan || "giganto") === id ? a.record : null;
  return id === "wyvern" ? a.wyvern?.record : a.record;
}
function titanEnding(id) {
  return {
    isActive: (g) =>
      !!titanRecord(g, id)?.portal ||
      !!(g.giganto?.active && (g.giganto.session?.titan || "giganto") === id),
    async end(g) {
      const a = g.giganto;
      if (a.active) return a.exit({ force: true });
      const r = titanRecord(g, id);
      if (!r?.portal) return false;
      if (r.portal.cell && !r.used.includes(r.portal.cell))
        r.used.push(r.portal.cell);
      r.portal = null;
      r.cooldownUntil = g.tickCount + Math.round(r.config.cooldown * 20);
      if (id === "wyvern") {
        if (a.wyvern.mesh) disposeTitanObject(a.wyvern.mesh);
        a.wyvern.mesh = null;
        a.nearWyvernPortal = false;
      } else {
        if (a.portalMesh) disposeTitanObject(a.portalMesh);
        a.portalMesh = null;
        a.nearPortal = false;
      }
      if (a.prompt) a.prompt.hidden = true;
      return true;
    },
  };
}
function siteFor(g, id) {
  if (id === "devin-temple")
    return g.dimension === "overworld" &&
      entities(g).some((e) => e.encounter === id && alive(e))
      ? { ...g.player, id }
      : null;
  if (!(id in INFERNAL_KINDS) || g.dimension !== "cinderwild") return null;
  return nearest(
    g,
    Object.entries(g.world.settlements || {})
      .filter(
        ([key, s]) =>
          s?.site?.kind === id &&
          entities(g).some((e) => e.encounter === key && alive(e)),
      )
      .map(([key, s]) => ({ ...s.site, id: key })),
  );
}
export function resumeGuardSite(g, id) {
  const s = record(g, id);
  if (!s?.encounterPaused) return;
  s.encounterPaused = false;
  s.created = (s.created || []).filter((i) => (s.defeated || []).includes(i));
}
function guardEnding(id) {
  return {
    isActive: (g) => !!siteFor(g, id),
    end(g) {
      const site = siteFor(g, id);
      if (!site) return false;
      const r = (g.world.settlements[site.id] ||= {
        created: [],
        defeated: [],
      });
      r.encounterPaused = true;
      removeActors(g, (e) => e.encounter === site.id);
      return true;
    },
  };
}
function activeCity(g) {
  if (g.dimension !== "end") return null;
  return (
    nearest(
      g,
      entities(g).filter((e) => e.type === "shulker" && e.city && alive(e)),
    )?.city || null
  );
}
function activePalm(g) {
  if (g.dimension !== "overworld") return null;
  const sites = (g.world.palm?.sites || []).filter((s) => s.phase === "active");
  const trial = g.player.standData?.trial;
  return sites.find((s) => s.id === trial?.site) || nearest(g, sites);
}
export const ENCOUNTER_ENDINGS = {
  ...Object.fromEntries(Object.entries(PSYCHIC_MOBS).filter(([, spec]) => spec.boss).map(([type]) => [
    type, { isActive: (g) => !!activePsychicBoss(g, type), end: (g) => endPsychicBoss(g, type) },
  ])),
  giganto: titanEnding("giganto"),
  wyvern: titanEnding("wyvern"),
  biolizard: {
    isActive: (g) => !!(g.biolizard?.active || g.biolizard?.record?.rift),
    async end(g) {
      const b = g.biolizard;
      if (b.active) return b.finish();
      if (!b.record.rift) return false;
      b.record.rift = null;
      b.record.riftCooldown = 45;
      b.near = false;
      if (b.prompt) b.prompt.hidden = true;
      if (b.rift) {
        b.rift.removeFromParent();
        b.disposeRift();
        b.rift = null;
      }
      return true;
    },
  },
  "lord-verity": {
    isActive: (g) =>
      g.dimension === "overworld" && !!record(g, "lord-verity")?.active,
    end(g) {
      const r = record(g, "lord-verity");
      if (!r?.active) return false;
      const id = r.active.id;
      const players = [
        g.player,
        ...(g.multiplayer?.peers?.values?.() || []),
      ].map((a) => a.player || a);
      for (const p of players)
        if (p.verityDance?.id === id) clearVerityDance(p);
      for (const s of Object.values(g.multiplayer?.savedPlayers || {}))
        if (s.player?.verityDance?.id === id) clearVerityDance(s.player);
      r.active = null;
      r.next = (g.world.tick || g.tickCount || 0) + VERITY.revisit;
      g.verity?.clear();
      g.resetControls?.();
      return true;
    },
  },
  dragoon: {
    isActive: (g) =>
      g.dimension === "end" &&
      entities(g).some((e) => e.type === "dragoon" && alive(e) && !e.dying),
    end(g) {
      const s = g.world.endgame || {};
      s.encounterPaused = true;
      removeActors(
        g,
        (e) => e.type === "dragoon" || (e.type === "end_crystal" && !e.placed),
      );
      s.orbs = (s.orbs || []).filter((o) => o.kind !== "breath");
      s.clouds = [];
      return true;
    },
  },
  incursion: {
    isActive: (g) =>
      g.dimension === "overworld" &&
      ["emerging", "battle"].includes(record(g, INVASION)?.phase),
    end(g) {
      const s = record(g, INVASION);
      if (!s) return false;
      s.endedPhase = s.phase;
      s.phase = "ended";
      delete s.grab;
      for (const ctx of palmContexts(g)) delete ctx.player.riftGrip;
      removeActors(g, (e) => e.encounter === INVASION);
      g.hostileProjectiles = (g.hostileProjectiles || []).filter(
        (q) => !q.orbBullet,
      );
      g.renderer?.incursionVisual?.clear();
      return true;
    },
  },
  "mad-titan": {
    isActive: (g) => g.dimension === "cinderwild" && !!activeTrial(g),
    end: endTitanTrial,
  },
  "devin-temple": guardEnding("devin-temple"),
  ...Object.fromEntries(
    Object.keys(INFERNAL_KINDS).map((id) => [id, guardEnding(id)]),
  ),
  "end-city": {
    isActive: (g) => !!activeCity(g),
    end(g) {
      const city = activeCity(g);
      if (!city) return false;
      const s = g.world.endgame;
      s.cityPaused ||= {};
      s.cityPaused[city] = true;
      s.cityHealth ||= {};
      const ids = entities(g)
        .filter((e) => e.city === city)
        .map((e) => e.id);
      for (const e of entities(g))
        if (e.city === city && alive(e))
          s.cityHealth[e.id] = { hp: e.hp, age: e.age };
      removeActors(g, (e) => e.city === city);
      s.orbs = (s.orbs || []).filter(
        (o) => !ids.some((id) => o.id?.startsWith("shell:" + id + ":")),
      );
      return true;
    },
  },
  "devils-palm": {
    isActive: (g) => !!activePalm(g),
    end(g) {
      const site = activePalm(g);
      if (!site) return false;
      site.phase = "ruin";
      const s = g.world.palm;
      s.revision++;
      s.nextSearch = g.tickCount + 1200;
      for (const ctx of palmContexts(g))
        if (ctx.player.standData?.trial?.site === site.id)
          ctx.player.standData.trial = null;
      for (const saved of Object.values(g.multiplayer?.savedPlayers || {}))
        if (saved.player?.standData?.trial?.site === site.id)
          saved.player.standData.trial = null;
      invalidatePalm(g.world, [site]);
      if (g.renderer) {
        g.renderer.epoch++;
        g.renderer.jobs?.clear();
      }
      return true;
    },
  },
  watcher: {
    isActive: (g) =>
      g.dimension === "overworld" &&
      entities(g).some((e) => e.type === "watcher" && alive(e)),
    end(g) {
      removeActors(g, (e) => e.type === "watcher");
      const s = (g.world.settlements["cave-watcher"] ||= { checks: 0 });
      s.nextCheck = g.tickCount + 1200;
      return true;
    },
  },
};
export function encounterEndUnavailable(g, entry) {
  if (!g.active || !g.world) return "Open a world first.";
  const ownTitan =
    ["giganto", "wyvern"].includes(entry.id) &&
    g.giganto?.active &&
    (g.giganto.session?.titan || "giganto") === entry.id;
  if (
    (g.multiplayer?.isGuest ||
      g.multiplayer?.peer ||
      (g.multiplayer?.connected &&
        g.multiplayer.game &&
        g.multiplayer.game !== g)) &&
    !ownTitan
  )
    return "Only the world host can end this encounter.";
  if (g.player.health <= 0) return "Respawn first.";
  if (g.giganto?.pending || g.giganto?.closing || g.biolizard?.pending)
    return "Wait for the encounter transition to finish.";
  if (!entry.isActive?.(g)) return "This encounter is not active.";
  return "";
}
