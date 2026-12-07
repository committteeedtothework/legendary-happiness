import { createPlayer } from "./physics.js";
import { achievementState } from "./achievements.js";
import { selectRealm } from "./realms.js";
import { HEAVEN_SPAWN, HEAVEN_GATE, HEAVEN_JESUS } from "./heaven-terrain.js";
export const HEAVEN_DEATH_CHANCE = 0.05;
export const SKY_CHECK_SECONDS = 45,
  SKY_CHANCE = 0.25,
  SKY_DURATION = 16,
  SKY_COOLDOWN = 120;
export const emptyHeaven = () => ({
  version: 1,
  pending: false,
  choice: false,
  visits: 0,
  deaths: 0,
});
export function restoreHeaven(raw) {
  const r = emptyHeaven();
  if (raw?.version !== 1) return r;
  for (const k of ["pending", "choice"]) r[k] = raw[k] === true;
  for (const k of ["visits", "deaths"])
    r[k] = Number.isSafeInteger(raw[k])
      ? Math.max(0, Math.min(1e9, raw[k]))
      : 0;
  return r;
}
export function heavenEligible(g) {
  return (
    g.active &&
    g.mode === "survival" &&
    g.dimension === "overworld" &&
    !g.multiplayer?.connected &&
    !g.multiplayer?.isGuest &&
    !g.multiplayer?.peer &&
    !g.giganto?.active &&
    !g.biolizard?.active &&
    !g.verity?.active &&
    !["active", "victory"].includes(g.player.standData?.trial?.phase)
  );
}

// Friendly exploration still permits normal inventory drops and pickup. Items
// never despawn here, and anything falling off an island is carried to safety.
export function tickHeavenDrops(g, dt) {
  for (const d of g.drops || []) {
    if (d.count <= 0) continue;
    d.delay = Math.max(0, (d.delay || 0) - dt * 20);
    d.age = (d.age || 0) + dt * 20;
    d.vy = Math.max(-15, (d.vy || 0) - dt * 20);
    const y = d.y + d.vy * dt;
    if (g.world.solid(d.x, y, d.z)) {
      d.y = Math.floor(y) + 1.03;
      d.vy = 0;
    } else d.y = y;
    if (d.y < 112 || Math.hypot(d.x, d.z) > 125)
      Object.assign(d, HEAVEN_SPAWN, { y: HEAVEN_SPAWN.y + 0.5, vy: 0 });
    if (
      !d.delay &&
      Math.hypot(d.x - g.player.x, d.y - g.player.y - 0.5, d.z - g.player.z) <
        1.7
    ) {
      const { x, y, z, vy, age, delay, uid, ...stack } = d;
      const before = d.count;
      d.count = g.inventory.add(stack);
      if (d.count < before) g.ui?.updateHotbar?.();
    }
  }
  g.drops = (g.drops || []).filter((d) => d.count > 0);
}

export class Heaven {
  constructor(game, { random = Math.random, changeRealm = selectRealm } = {}) {
    this.g = game;
    this.random = random;
    this.changeRealm = changeRealm;
    this.load();
    game.ui?.overlay?.addEventListener("click", (e) => {
      const b = e.target.closest("[data-heaven]");
      if (!b) return;
      if (b.dataset.heaven === "return") this.returnToOverworld();
      else this.explore();
    });
  }
  get active() {
    return this.g.dimension === "heaven";
  }
  load(raw) {
    this.record = restoreHeaven(raw);
    this.sky = null;
    this.skyWait = SKY_CHECK_SECONDS;
    this.skyCooldown = 0;
    this.showArrival = false;
    this.lastDeathPlayer = null;
  }
  export() {
    return { ...this.record };
  }
  death() {
    if (!heavenEligible(this.g) || this.g.player.health > 0) return false;
    if (this.lastDeathPlayer === this.g.player) return this.record.pending;
    this.lastDeathPlayer = this.g.player;
    this.record.deaths++;
    this.record.pending = this.random() < HEAVEN_DEATH_CHANCE;
    return this.record.pending;
  }
  enter() {
    const g = this.g;
    if (!this.record.pending || !heavenEligible(g)) return false;
    const old = g.player;
    this.changeRealm(g, "heaven");
    if (!this.active) return false;
    g.player = createPlayer(HEAVEN_SPAWN, {
      achievements: achievementState(old),
      aquaticId: old.aquaticId,
      multiplayerStats: old.multiplayerStats,
      xp: old.xp,
    });
    if (old.standData) {
      g.player.standData = {
        ...old.standData,
        trial: null,
        summoned: false,
        transformed: false,
      };
    }
    this.record.pending = false;
    this.record.choice = true;
    this.record.visits++;
    this.sky = null;
    g.renderer.loadAround(g.player.x, g.player.z, 3, 9);
    g.pause();
    this.choices();
    this.persist();
    return true;
  }
  choices() {
    if (!this.active) return;
    const g = this.g;
    g.pause();
    g.ui.setScreen(
      "heaven",
      `<div class="pause-shade"></div><main class="dialog compact"><h2>Heaven</h2><p>A quiet place above the clouds. Stay and explore, or return to the Overworld.</p><p>The golden arch and pause menu can take you home whenever you choose.</p><button class="primary wide" data-action="heaven-explore" data-heaven="explore">Stay and Explore</button><button class="secondary wide" data-action="heaven-return" data-heaven="return">Return to Overworld</button></main>`,
    );
  }
  explore() {
    if (!this.active) return;
    this.record.choice = false;
    this.g.ui.play();
    this.g.resume();
    this.persist();
  }
  returnToOverworld() {
    if (!this.active) return false;
    this.record.pending = false;
    this.record.choice = false;
    this.g.respawn({ preserveXP: true });
    return true;
  }
  persist() {
    this.g.save().catch((e) => this.g.ui.toast("Save failed: " + e.message));
  }
  update(dt) {
    const g = this.g;
    if (!g.active) {
      this.sky = null;
      return;
    }
    if (this.record.pending && g.player.health <= 0) {
      this.enter();
      return;
    }
    if (this.active) {
      this.sky = null;
      if (g.running) tickHeavenDrops(g, dt);
      if (this.showArrival) {
        this.showArrival = false;
        this.choices();
      }
      if (
        g.running &&
        (g.player.y < 112 || Math.hypot(g.player.x, g.player.z) > 125)
      ) {
        Object.assign(g.player, HEAVEN_SPAWN, {
          vx: 0,
          vy: 0,
          vz: 0,
          fallStart: HEAVEN_SPAWN.y,
          onGround: false,
        });
        g.ui.toast("The clouds carry you back to safety.");
      }
      return;
    }
    if (
      !g.running ||
      g.dimension !== "overworld" ||
      g.giganto?.active ||
      g.biolizard?.active ||
      g.verity?.active
    ) {
      this.sky = null;
      return;
    }
    if (this.sky) {
      this.sky.age += dt;
      if (this.sky.age >= SKY_DURATION) this.sky = null;
    }
    this.skyCooldown = Math.max(0, this.skyCooldown - dt);
    this.skyWait -= dt;
    if (this.skyWait > 0) return;
    const p = g.player;
    if (
      this.sky ||
      this.skyCooldown ||
      p.pitch < 0.55 ||
      g.world.skyHeight(p.x, p.z) > p.y + 1.6
    )
      return;
    this.skyWait = SKY_CHECK_SECONDS;
    if (this.random() < SKY_CHANCE) {
      this.sky = { age: 0, yaw: p.yaw };
      this.skyCooldown = SKY_COOLDOWN;
    }
  }
  use() {
    if (!this.active) return false;
    const p = this.g.player;
    if (
      [HEAVEN_GATE, HEAVEN_JESUS].some(
        (v) => Math.hypot(p.x - v.x, p.z - v.z) < 7,
      )
    )
      this.choices();
    return true;
  }
}
