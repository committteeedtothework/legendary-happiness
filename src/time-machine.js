import { B, BLOCKS } from "./data.js";
import { Inventory } from "./inventory.js";
import {
  TIME_ERAS,
  TIME_STONE_COST,
  emptyTimeRecord,
  restoreTimeRecord,
  captureTimeline,
  initialTimelines,
  safeTimeArrival,
  countTimeStones,
  consumeTimeStones,
} from "./time-travel.js";
import { restoreRealm } from "./realms.js";
import { playWorldSound } from "./spatial-audio.js";
const clone = (x) => JSON.parse(JSON.stringify(x));
const title = (era) => era[0].toUpperCase() + era.slice(1);
export function useTimeMachine(g) {
  const b = BLOCKS[g.target?.id];
  if (!b?.timeMachine || g.player.crouching) return false;
  if (g.multiplayer?.peer || g.multiplayer?.isGuest) {
    g.ui.toast("Time travel is available in singleplayer.");
    return true;
  }
  g.timeMachine.open(g.target);
  return true;
}
export class TimeMachine {
  constructor(game) {
    this.g = game;
    this.record = emptyTimeRecord();
    this.busy = false;
    this.badge = document.createElement("div");
    this.badge.id = "time-era-badge";
    this.badge.hidden = true;
    this.flash = document.createElement("div");
    this.flash.id = "time-travel-flash";
    document.querySelector("#app").append(this.badge, this.flash);
    game.ui.overlay.addEventListener("click", (e) => {
      if (e.target.closest("[data-time-activate]")) this.activate();
      const button = e.target.closest("[data-time-era]");
      if (button) this.travel(button.dataset.timeEra);
    });
    addEventListener(
      "keydown",
      (e) => {
        if (game.ui.screen === "time-machine" && e.code === "Escape") {
          e.preventDefault();
          e.stopImmediatePropagation();
          if (!this.busy) game.resume();
        }
      },
      true,
    );
  }
  load(raw) {
    const r = restoreTimeRecord(raw);
    if (!r)
      throw Error("Time machine save data is damaged. Restore a world backup.");
    this.record = r;
    this.busy = false;
    this.site = null;
    this.update();
  }
  export() {
    const r = clone(this.record);
    delete r.archives[r.era];
    return r;
  }
  available() {
    const g = this.g;
    return (
      g.active &&
      g.dimension === "overworld" &&
      !g.multiplayer?.connected &&
      !g.multiplayer?.isGuest &&
      !g.multiplayer?.peer &&
      !g.giganto?.active &&
      !g.biolizard?.active &&
      g.player.health > 0
    );
  }
  validSite() {
    const g = this.g,
      p = this.site;
    return (
      p &&
      BLOCKS[g.world.get(p.x, p.y, p.z)]?.timeMachine &&
      Math.hypot(
        g.player.x - p.x - 0.5,
        g.player.y - p.y,
        g.player.z - p.z - 0.5,
      ) < 6
    );
  }
  open(site = this.site) {
    if (this.busy) return;
    const g = this.g;
    this.site = site && { x: site.x, y: site.y, z: site.z };
    if (!this.validSite()) return;
    if (!this.available()) {
      g.ui.toast("Use the Time Machine in the Overworld in singleplayer.");
      return;
    }
    g.pause();
    this.panel();
  }
  panel(message = "") {
    const g = this.g,
      b =
        this.site && BLOCKS[g.world.get(this.site.x, this.site.y, this.site.z)];
    const powered = !!b?.powered,
      count = countTimeStones(g.inventory);
    const cards = TIME_ERAS.map((era) => {
      const a = this.record.archives[era],
        day =
          Math.floor(
            (era === this.record.era ? g.time : (a?.time ?? g.time)) / 24000,
          ) + 1;
      return `<button class="time-era-card ${era}" data-time-era="${era}" ${this.busy || !powered || era === this.record.era ? "disabled" : ""}><span>${era === "past" ? "◷" : era === "future" ? "◴" : "◉"}</span><strong>${title(era)}</strong><small>${era === this.record.era ? "You are here" : a ? "Day " + day : "Begin this timeline"}</small></button>`;
    }).join("");
    g.ui.setScreen(
      "time-machine",
      `<main class="dialog time-machine-dialog" aria-busy="${this.busy}"><div class="time-machine-heading"><span aria-hidden="true">⌛</span><div><h2>Time Machine</h2><p>${powered ? "Powered · Ready to travel" : `${count} / ${TIME_STONE_COST} Time Stones`}</p></div></div><p>${powered ? "Past: prehistoric wildlife. Future: neon cities and robots. Your builds save separately in each timeline." : "Defeat Giganto, Wyvern or Biolizard to earn Time Stones. Insert three to power this machine permanently."}</p><div class="time-era-grid">${cards}</div>${!powered ? `<button class="primary wide" data-time-activate ${this.busy || count < TIME_STONE_COST ? "disabled" : ""}>Insert ${TIME_STONE_COST} Time Stones</button>` : ""}<p class="time-machine-note" role="status">${this.busy ? "Saving timeline…" : message || "Your inventory travels with you. Nether and End portals work only in the present."}</p><button class="wide" data-action="resume" data-pad-command="back" ${this.busy ? "disabled" : ""}>Back to Game</button></main>`,
    );
  }
  async activate() {
    const g = this.g;
    if (this.busy || !this.available() || !this.validSite()) return false;
    const p = this.site,
      id = g.world.get(p.x, p.y, p.z);
    if (BLOCKS[id]?.powered) return false;
    if (countTimeStones(g.inventory) < TIME_STONE_COST) {
      this.panel("You need three Time Stones.");
      return false;
    }
    const old = clone(g.inventory.export());
    this.busy = true;
    this.panel();
    try {
      consumeTimeStones(g.inventory);
      g.world.set(p.x, p.y, p.z, B.powered_time_machine);
      await g.save();
      this.busy = false;
      g.ui.updateHotbar();
      playWorldSound(g, "rune", p);
      this.panel("The machine is powered.");
      return true;
    } catch (e) {
      g.inventory = new Inventory(old);
      g.world.set(p.x, p.y, p.z, id);
      this.busy = false;
      this.panel("Could not save activation. Your stones were returned.");
      return false;
    }
  }
  async travel(era) {
    const g = this.g;
    if (
      this.busy ||
      !TIME_ERAS.includes(era) ||
      era === this.record.era ||
      !this.available() ||
      !this.validSite() ||
      !BLOCKS[g.world.get(this.site.x, this.site.y, this.site.z)]?.powered
    )
      return false;
    this.busy = true;
    this.panel();
    let rollback;
    try {
      // Commit the source first. A failed target write restores the source in
      // memory while the previous durable save remains recoverable on disk.
      await g.save();
      const source = captureTimeline(g),
        oldRecord = clone(this.record);
      rollback = {
        record: oldRecord,
        world: g.world,
        realms: g.realms,
        entities: g.entities,
        drops: g.drops,
        dimension: g.dimension,
        position: { ...g.player },
        time: g.time,
        spawn: g.spawn,
        portalLinks: g.portalLinks,
        lastDeath: g.lastDeath,
      };
      if (!this.record.seed) {
        this.record.seed = g.world.seed;
        this.record.archives = initialTimelines(source, this.record.era);
      }
      this.record.archives[this.record.era] = source;
      const target = this.record.archives[era];
      if (!target) throw Error("This timeline is unavailable.");
      const realms = Object.fromEntries(
          Object.entries(target.realms).map(([d, data]) => [
            d,
            restoreRealm(this.record.seed, d, data, era),
          ]),
        ),
        state = realms.overworld,
        arrival = safeTimeArrival(state.world, target.position);
      this.record.era = era;
      Object.assign(g, {
        world: state.world,
        realms,
        entities: state.entities,
        drops: state.drops,
        dimension: "overworld",
        time: target.time,
        spawn: clone(target.spawn),
        portalLinks: clone(target.portalLinks || {}),
        lastDeath: target.lastDeath && clone(target.lastDeath),
      });
      Object.assign(g.player, target.position, arrival, {
        vx: 0,
        vy: 0,
        vz: 0,
        onGround: true,
        fallStart: arrival.y,
      });
      delete g.player.boatId;
      delete g.player.fishing;
      delete g.player.tricksterDash;
      g.standProjectiles = [];
      g.sharedStandProjectiles = [];
      g.seekers = [];
      g.pistolTraces = [];
      g.hostileProjectiles = [];
      g.portalCharge = 0;
      g.portalCooldown = 100;
      g.seedEraPopulation?.();
      g.renderer.setWorld(g.world);
      g.renderer.loadAround(g.player.x, g.player.z, 2, 9);
      await g.save();
      this.busy = false;
      this.site = null;
      g.resume();
      this.flash.classList.remove("active");
      void this.flash.offsetWidth;
      this.flash.classList.add("active");
      playWorldSound(g, "portal", g.player);
      g.ui.announce(
        title(era).toUpperCase(),
        `Day ${Math.floor(g.time / 24000) + 1}`,
      );
      this.update();
      return true;
    } catch (e) {
      if (rollback) {
        const r = rollback;
        this.record = r.record;
        Object.assign(g, {
          world: r.world,
          realms: r.realms,
          entities: r.entities,
          drops: r.drops,
          dimension: r.dimension,
          time: r.time,
          spawn: r.spawn,
          portalLinks: r.portalLinks,
          lastDeath: r.lastDeath,
        });
        g.player = r.position;
        g.renderer.setWorld(g.world);
        g.renderer.loadAround(g.player.x, g.player.z, 2, 9);
      }
      this.busy = false;
      this.panel(
        "Could not save travel. You are still in your original timeline.",
      );
      return false;
    }
  }
  update() {
    const g = this.g,
      era = this.record.era;
    const hidden =
      !g.active ||
      g.ui.screen !== "play" ||
      g.giganto?.active ||
      g.biolizard?.active ||
      !this.record.seed;
    if (this.badge.hidden !== hidden) this.badge.hidden = hidden;
    if (this.badge.dataset.era !== era) this.badge.dataset.era = era;
    const text = `${title(era)} · Day ${Math.floor((g.time || 0) / 24000) + 1}`;
    if (this.badge.textContent !== text) this.badge.textContent = text;
  }
}
