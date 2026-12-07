import {rewardTimeStone} from "./time-stones.js";
import {Inventory} from "./inventory.js";
import {
  BIO,
  biolizardSession,
  restoreBiolizardSession,
  stepBiolizard,
  latchedBiolizardInput,
} from "./biolizard-simulation.js";
import {
  BiolizardView,
  timeSpaceRift,
  animateTimeSpaceRift,
} from "./biolizard-view.js";
import { loadShadowModel } from "./shadow-model.js";
import { loadBiolizardModel } from "./biolizard-model.js";
import { BiolizardAudio } from "./biolizard-audio.js";
import { RiftCollapse } from "./biolizard-rift.js";
import { BLOCKS, B, MIN_Y, MAX_Y } from "./data.js";
import { danceLocked } from "./verity-simulation.js";
import { activeTrial } from "./rift-trial.js";
import { cloneState } from "./compat.js";
import {
  readController,
  padGlyph,
  controllerConfig,
} from "./controller-data.js";
const freshRecord = () => ({
  schema: 1,
  rift: null,
  session: null,
  completed: 0,
  best: null,
  riftCooldown: 0,
});
const finiteSite = (p) =>
  p &&
  [p.x, p.y, p.z].every(Number.isFinite) &&
  Math.abs(p.x) < 3e7 &&
  Math.abs(p.z) < 3e7 &&
  p.y > MIN_Y &&
  p.y < MAX_Y - 6;
export function safeAnomalySite(g, x, y, z) {
  if (g.dimension !== "overworld" || !finiteSite({ x, y, z })) return false;
  if (
    g.world.protectedAreas?.some(
      (a) => Math.hypot(a.x - x, a.z - z) < (a.radius || 20) + 4,
    )
  )
    return false;
  for (let dx = -1; dx <= 1; dx++)
    for (let dz = -1; dz <= 1; dz++) {
      const block = BLOCKS[g.world.get(x + dx, y - 1, z + dz)];
      if (
        !block?.solid ||
        block.fluid ||
        /leaves|log|cactus|magma/.test(block.key) ||
        (block.shape && block.shape !== "cube")
      )
        return false;
      for (let h = 0; h < 6; h++)
        if (g.world.get(x + dx, y + h, z + dz) !== B.air) return false;
    }
  return true;
}
export class BiolizardEncounter {
  constructor(game) {
    this.game = game;
    this.record = freshRecord();
    this.keys = new Set();
    this.presses = new Set();
    this.touchKeys = new Set();
    this.touchPointers = new Map();
    this.audio = new BiolizardAudio(game);
    this.active = false;
    this.pending = false;
    this.scan = 0;
    const app = document.querySelector("#app");
    this.hud = document.createElement("section");
    this.hud.id = "biolizard-hud";
    this.hud.hidden = true;
    this.hud.innerHTML =
      '<div class="bio-status"><strong id="bio-time">00:00:00</strong><div class="bio-rings"><i aria-hidden="true"></i><b id="bio-rings">030</b></div></div><div class="bio-enemy"><strong>THE BIOLIZARD</strong><div role="progressbar" aria-label="Biolizard health" aria-valuemin="0" aria-valuemax="6" aria-valuenow="6"><i></i></div><small>Enemy</small></div><div class="bio-title"><h1>THE BIOLIZARD</h1><span>The prototype of the ultimate life</span></div><div class="bio-target" hidden>⌖<small>HOMING</small></div><div class="bio-objective" role="status"><b></b><span></span></div><button class="bio-pause" aria-label="Pause Biolizard fight" data-bio="pause"><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M5 3h3v14H5zm7 0h3v14h-3z"/></svg></button><div class="bio-controls"></div><div class="bio-avatar"><svg viewBox="0 0 64 64" aria-hidden="true"><path fill="#050912" stroke="#fff" stroke-width="1.4" d="m9 11 18 5 13-13 2 14 18 7-14 8 13 12-18-2-3 16-13-12-19 6 8-19L3 22l16 1z"/><path fill="#e92c43" d="m29 17 10-11-5 19-15 8 7-12zm15 10 11-2-10 8-9 1zm-7 17 9-4 10 4-17 4z"/><path fill="#dcc6a4" d="m22 35 18-2 4 10-9 8-17-6z"/><path fill="white" d="m18 28 14 3-5 8-12-5zm16 3 13-6-1 11-9 4z"/><path fill="#df203c" d="m26 31 4 1-2 7-3-2zm12 1 4-2-1 8-3 1z"/><path fill="#171722" d="m16 34 8 1-4 5-7-2z"/></svg><div><strong>SHADOW</strong><span id="bio-hits">HITS 00 / 06</span></div></div>';
    app.append(this.hud);
    this.prompt = document.createElement("button");
    this.prompt.id = "biolizard-rift-prompt";
    this.prompt.hidden = true;
    this.prompt.textContent = "E · Enter Rift in Time and Space Anomaly";
    app.append(this.prompt);
    this.prompt.addEventListener("click", () => this.enter());
    this.touch = document.createElement("div");
    this.touch.id = "biolizard-touch";
    this.touch.hidden = true;
    this.touch.innerHTML =
      '<div class="bio-dpad"><button data-key="KeyW" aria-label="Move inward">▲</button><button data-key="KeyA" aria-label="Circle left">◀</button><button data-key="KeyS" aria-label="Move outward">▼</button><button data-key="KeyD" aria-label="Circle right">▶</button></div><div class="bio-touch-actions"><button data-key="ShiftLeft">Skate</button><button data-key="ControlLeft">Slide</button><button data-key="KeyX">Homing</button><button data-key="Space">Jump</button></div>';
    app.append(this.touch);
    this.touch.addEventListener("pointerdown", (e) => {
      const b = e.target.closest("[data-key]");
      if (!b || !game.running) return;
      e.preventDefault();
      game.pointerLockFallback = true;
      game.lockRequested = false;
      document.exitPointerLock?.();
      if (e.pointerType === "touch") game.touch?.activate();
      this.touchPointers.set(e.pointerId, b.dataset.key);
      this.touchKeys.add(b.dataset.key);
      if (b.dataset.key === "Space") this.presses.add("jump");
      if (b.dataset.key === "ControlLeft") this.presses.add("slide");
      if (b.dataset.key === "KeyX") this.presses.add("attack");
      try {
        b.setPointerCapture(e.pointerId);
      } catch {
        /* Mouse capture can release asynchronously; global pointerup still clears this contact. */
      }
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
      addEventListener(
        type,
        (e) => {
          const key = this.touchPointers.get(e.pointerId);
          if (!key) return;
          this.touchPointers.delete(e.pointerId);
          if (![...this.touchPointers.values()].includes(key))
            this.touchKeys.delete(key);
        },
        true,
      );
    const click = (e) => {
      const b = e.target.closest("[data-bio]");
      if (!b) return;
      const action = b.dataset.bio;
      if (action === "pause") game.pause();
      if (action === "resume") this.resume();
      if (action === "retry") this.retry();
      if (action === "return") this.finish();
      if (action === "quit") game.quit();
      if (action === "music") {
        game.settings.biolizardMusic = game.settings.biolizardMusic === false;
        game.ui.saveSettings();
        this.pauseMenu();
      }
    };
    this.hud.addEventListener("click", click);
    game.ui.overlay.addEventListener("click", click);
    addEventListener(
      "keydown",
      (e) => {
        if (this.active) {
          if (["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName))
            return;
          if (e.code === "Escape") {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (!e.repeat) {
              if (game.running) game.pause();
              else if (game.ui.screen === "biolizard-pause") this.resume();
            }
            return;
          }
          if (game.ui.screen !== "play") return;
          e.preventDefault();
          e.stopImmediatePropagation();
          if (!e.repeat && !this.keys.has(e.code)) {
            if (e.code === "Space") this.presses.add("jump");
            if (e.code === "KeyX") this.presses.add("attack");
            if (["ControlLeft", "ControlRight"].includes(e.code))
              this.presses.add("slide");
          }
          this.keys.add(e.code);
          return;
        }
        if (e.code === "KeyE" && !e.repeat && this.near && game.running) {
          e.preventDefault();
          e.stopImmediatePropagation();
          this.enter();
        }
      },
      true,
    );
    addEventListener("keyup", (e) => this.keys.delete(e.code), true);
    addEventListener("blur", () => this.resetInput());
    addEventListener(
      "mousedown",
      (e) => {
        if (
          !this.active ||
          e.target !== game.renderer.gl.domElement ||
          !game.running
        )
          return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.button === 0) {
          if (!this.keys.has("Mouse0")) this.presses.add("attack");
          this.keys.add("Mouse0");
        }
      },
      true,
    );
    addEventListener("mouseup", () => this.keys.delete("Mouse0"), true);
    addEventListener(
      "wheel",
      (e) => {
        if (this.active && e.target === game.renderer.gl.domElement) {
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      { capture: true, passive: false },
    );
    addEventListener(
      "mousemove",
      (e) => {
        if (this.active && game.running) e.stopImmediatePropagation();
      },
      true,
    );
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.active && game.running) game.pause();
    });
  }
  get session() {
    return this.record.session;
  }
  resetInput() {
    this.keys.clear();
    this.presses.clear();
    this.touchKeys.clear();
    this.touchPointers.clear();
    this.accumulator = 0;
  }
  connectedPad() {
    return this.game.settings.controller?.enabled === false
      ? null
      : navigator.getGamepads?.()?.find((p) => p?.connected);
  }
  padLabel(action) {
    const config = controllerConfig(this.game.settings.controller);
    if (config.preset === "custom")
      return config.bindings[action] < 0
        ? "Unbound"
        : `Button ${config.bindings[action] + 1}`;
    const family =
      this.padFamily ||
      (this.connectedPad()
        ? readController(this.connectedPad(), config).family
        : "xbox");
    return padGlyph(family, action);
  }
  export() {
    const record = cloneState(this.record);
    if (
      record.session &&
      this.audio.session === this.session &&
      this.audio.track
    )
      record.session.musicTime = this.audio.track.elapsed;
    return record;
  }
  hide() {
    this.active = false;
    this.pending = false;
    this.audio.silence();
    this.audio.reset();
    this.resetInput();
    this.hud.hidden = this.touch.hidden = this.prompt.hidden = true;
    this.view?.dispose();
    this.view = null;
    document.querySelector("#app").classList.remove("biolizard-active");
  }
  clear() {
    this.collapse?.dispose();
    this.collapse = null;
    this.hide();
    this.record = freshRecord();
    this.scan = 0;
    this.near = false;
    if (this.rift) {
      this.rift.removeFromParent();
      this.disposeRift();
    }
  }
  disposeRift() {
    if (!this.rift) return;
    this.rift.traverse((o) => {
      o.geometry?.dispose();
      if (o.material) o.material.dispose();
    });
    this.rift = null;
  }
  load(data) {
    this.clear();
    if (data?.schema !== 1) return;
    this.record.completed = Math.max(
      0,
      Math.min(1e6, Math.floor(data.completed) || 0),
    );
    this.record.best =
      Number.isFinite(data.best) && data.best > 0 ? data.best : null;
    this.record.riftCooldown = Number.isFinite(data.riftCooldown)
      ? Math.max(0, Math.min(45, data.riftCooldown))
      : 0;
    if (finiteSite(data.rift))
      this.record.rift = { x: data.rift.x, y: data.rift.y, z: data.rift.z };
    const session = restoreBiolizardSession(data.session);
    if (
      session &&
      !this.game.giganto.active &&
      this.game.dimension === "overworld"
    ) {
      this.record.session = session;
      this.active = true;
      this.activateView();
    }
  }
  available() {
    const g = this.game;
    return (
      g.active &&
      g.dimension === "overworld" &&
      !g.multiplayer?.connected &&
      !g.giganto.active &&
      !g.giganto.pending &&
      !danceLocked(g.player) &&
      !activeTrial(g) &&
      g.player.health > 0
    );
  }
  summonRift() {
    if (!this.available() || this.active || this.pending || this.collapse)
      return false;
    const g = this.game,
      p = g.player;
    for (let i = 0; i < 24; i++) {
      const a = p.yaw + (i * Math.PI) / 12,
        d = i < 12 ? 15 : 23,
        x = Math.floor(p.x + Math.sin(a) * d),
        z = Math.floor(p.z + Math.cos(a) * d);
      const y = g.world.terrain(x, z).h + 1;
      if (!safeAnomalySite(g, x, y, z)) continue;
      this.record.rift = { x: x + 0.5, y, z: z + 0.5 };
      this.record.riftCooldown = 0;
      this.scan = 0;
      g.save().catch(() =>
        g.ui.toast("Anomaly save failed. Export a world backup."),
      );
      return true;
    }
    return false;
  }
  overworld(dt) {
    const g = this.game;
    if (this.collapse && !this.collapse.update(g.running ? dt : 0))
      this.collapse = null;
    this.near = false;
    this.prompt.hidden = true;
    if (!this.available() || this.active) {
      if (this.rift) this.rift.visible = false;
      return;
    }
    if (g.running)
      this.record.riftCooldown = Math.max(0, this.record.riftCooldown - dt);
    this.scan += g.running ? dt : 0;
    if (
      !this.record.rift &&
      !this.collapse &&
      !this.record.riftCooldown &&
      this.scan > 8
    ) {
      this.scan = 0;
      if (this.summonRift())
        g.ui.toast("A Rift in Time and Space Anomaly appeared nearby.", 6500);
    }
    const p = this.record.rift;
    if (!p) return;
    if (!this.rift) {
      this.rift = timeSpaceRift();
      g.renderer.scene.add(this.rift);
    }
    this.rift.position.set(p.x, p.y, p.z);
    this.rift.rotation.y = Math.atan2(g.player.x - p.x, g.player.z - p.z);
    animateTimeSpaceRift(this.rift, g.elapsed);
    this.rift.visible = Math.hypot(g.player.x - p.x, g.player.z - p.z) < 100;
    this.near =
      Math.hypot(g.player.x - p.x, g.player.y - p.y, g.player.z - p.z) < 4 &&
      safeAnomalySite(g, Math.floor(p.x), p.y, Math.floor(p.z));
    this.prompt.hidden = !this.near || g.ui.screen !== "play" || this.pending;
    this.prompt.textContent = `${this.connectedPad() ? this.padLabel("attack") : "E"} · Enter Rift in Time and Space Anomaly`;
    const pad = readController(this.connectedPad(), g.settings.controller);
    const interact = pad.buttons.attack;
    if (this.near && g.running && interact && !this.worldPadInteract)
      this.enter();
    this.worldPadInteract = interact;
  }
  async activateView() {
    const record = this.record;
    this.pending = true;
    this.audio.silence();
    this.game.audio.music?.silence();
    this.game.audio.silenceAmbient?.();
    this.game.audio.soundscape?.silence();
    const jukebox = this.game.jukebox;
    if (jukebox?.audio && jukebox.state === "playing") {
      jukebox.audio.pause();
      jukebox.state = "menu-paused";
      jukebox.autoResume = true;
    }
    document.querySelector("#app").classList.add("biolizard-active");
    try {
      const [asset, bossAsset] = await Promise.all([
        loadShadowModel(),
        loadBiolizardModel(),
        this.audio.prepare(),
      ]);
      if (record !== this.record || !this.active) return;
      this.view = new BiolizardView(this.game, asset, bossAsset);
      this.loadError = null;
    } catch (error) {
      this.loadError = error.message;
      this.pauseMenu();
    } finally {
      if (record === this.record) this.pending = false;
    }
  }
  async enter() {
    const g = this.game;
    if (
      this.pending ||
      this.active ||
      !this.available() ||
      !g.running ||
      !g.player.onGround ||
      !this.near
    )
      return false;
    this.pending = true;
    const record = this.record;
    try {
      await Promise.all([
        loadShadowModel(),
        loadBiolizardModel(),
        this.audio.prepare(),
      ]);
      if (
        record !== this.record ||
        !this.available() ||
        !g.running ||
        !this.near
      )
        return false;
      if (g.saving) await g.saving;
      this.record.session = biolizardSession();
      this.active = true;
      g.resetControls();
      this.resetInput();
      if (this.rift) this.rift.visible = false;
      this.prompt.hidden = true;
      await this.activateView();
      if (this.loadError) throw new Error(this.loadError);
      await g.save();
      return true;
    } catch (error) {
      this.hide();
      this.record.session = null;
      g.ui.toast("Could not open the anomaly: " + error.message, 7000);
      return false;
    } finally {
      this.pending = false;
    }
  }
  resume() {
    if (!this.active || this.pending || !this.view) return;
    this.resetInput();
    const pad = readController(
      this.connectedPad(),
      this.game.settings.controller,
    );
    this.session.previous = {
      jump: pad.buttons.jump,
      attack: pad.buttons.attack,
    };
    this.game.resume();
  }
  pauseMenu() {
    if (!this.active) return;
    const g = this.game;
    g.running = false;
    this.audio.silence();
    this.resetInput();
    g.ui.setScreen(
      "biolizard-pause",
      `<main class="dialog compact bio-dialog"><h2>Shadow · Biolizard</h2><p>Circle away from its head and tail. Slide under mouth-fired energy balls. Jump the water channels. Attack the glowing life-support pipe when exposed.</p><p>WASD / Left stick · Move<br>Space / ${this.padLabel("jump")} · Jump, then Homing Attack<br>X / Left click / ${this.padLabel("attack")} · Homing Attack<br>Ctrl / ${this.padLabel("crouch")} · Slide under energy balls<br>Shift / ${this.padLabel("mine")} · Faster skating</p>${!this.loadError ? '<button class="primary wide" data-bio="resume">Continue</button>' : "<p>Shadow could not load. Return to the Overworld and try again.</p>"}<button data-bio="music">Arena Music: ${g.settings.biolizardMusic === false ? "Off" : "On"}</button><button data-bio="retry">Restart fight</button><button data-bio="return">Return to Overworld</button><button data-action="encounters">Encounters</button><button data-bio="quit">Save and Quit</button></main>`,
    );
  }
  retry() {
    if (this.pending || !this.active) return;
    this.record.session = biolizardSession();
    this.audio.reset();
    this.lastSave = 0;
    if (this.view) this.view.lastCamera = false;
    this.resume();
  }
  async finish() {
    if (this.pending || !this.active) return false;
    this.pending = true;
    this.game.running = false;
    this.audio.silence();
    const previous = cloneState(this.record),
      s = this.session,
      exitSite = this.record.rift && { ...this.record.rift },
      previousInventory = cloneState(this.game.inventory.export()), previousDrops = this.game.drops.slice();
    if (s.stage === "victory") {
      this.record.completed++;
      rewardTimeStone(this.game, `biolizard:${this.record.completed}`);
      this.record.best = this.record.best
        ? Math.min(this.record.best, s.time)
        : s.time;
    }
    this.record.session = null;
    this.record.rift = null;
    this.record.riftCooldown = 45;
    try {
      await this.game.save();
      this.hide();
      this.scan = 0;
      if (exitSite) {
        this.collapse?.dispose();
        this.collapse = new RiftCollapse(
          this.game.renderer.scene,
          exitSite,
          this.rift || timeSpaceRift(),
          112,
          () => this.audio.event({ type: "rift-close", position: exitSite }),
        );
        this.rift = null;
        this.audio.event({ type: "rift-charge", position: exitSite });
      }
      this.game.resume();
      return true;
    } catch (error) {
      this.record = previous;
      this.game.inventory = new Inventory(previousInventory);
      this.game.drops = previousDrops;
      this.game.ui.toast("Could not save the return. Try again.");
      this.pauseMenu();
      return false;
    } finally {
      this.pending = false;
    }
  }
  padInput() {
    const p = this.connectedPad(),
      reading = readController(p, this.game.settings.controller),
      b = reading.buttons;
    this.padFamily = p ? reading.family : null;
    if (
      p &&
      (Object.values(b).some(Boolean) ||
        Math.hypot(reading.move.x, reading.move.y) > 0.2) &&
      this.game.controller
    ) {
      this.game.controller.lastDevice = "controller";
      this.game.controller.pad = p;
    }
    const start = b.pause,
      confirm = b.jump,
      up = b.up || reading.navigationMove.y < -0.6,
      down = b.down || reading.navigationMove.y > 0.6;
    if (start && !this.padPrevious?.start) {
      if (this.game.running) this.game.pause();
      else this.resume();
    }
    if (this.game.ui.screen !== "play") {
      const buttons = [...this.game.ui.overlay.querySelectorAll("button:not([disabled])")];
      let i = Math.max(0, buttons.indexOf(document.activeElement));
      if (up && !this.padPrevious?.up)
        i = (i + buttons.length - 1) % buttons.length;
      if (down && !this.padPrevious?.down) i = (i + 1) % buttons.length;
      if ((up || down) && buttons[i]) buttons[i].focus();
      if (confirm && !this.padPrevious?.confirm) buttons[i]?.click();
    }
    if (this.game.running && b.crouch && !this.padPrevious?.slide)
      this.presses.add("slide");
    this.padPrevious = { start, confirm, up, down, slide: b.crouch };
    return {
      x: reading.move.x + +b.right - +b.left,
      y: -reading.move.y + +b.up - +b.down,
      jump: confirm,
      attack: b.attack,
      slide: b.crouch,
      boost: b.mine,
    };
  }
  frame(dt) {
    const g = this.game,
      s = this.session;
    if (!s) return;
    if (!g.multiplayer?.connected) g.elapsed -= dt;
    g.audio.music?.silence();
    const pad = this.padInput();
    const playing =
      g.running && g.ui.screen === "play" && !this.pending && !!this.view;
    this.hud.hidden = !this.view || g.ui.screen !== "play";
    this.touch.hidden =
      !playing ||
      !(
        g.touch?.active ||
        (g.touch?.enabled?.() && matchMedia("(pointer: coarse)").matches)
      );
    if (playing) {
      const keys = new Set([...this.keys, ...this.touchKeys]);
      this.accumulator = (this.accumulator || 0) + dt;
      while (this.accumulator >= 1 / 60) {
        stepBiolizard(
          s,
          latchedBiolizardInput(
            s,
            {
              x: +keys.has("KeyD") - +keys.has("KeyA") + pad.x,
              y: +keys.has("KeyW") - +keys.has("KeyS") + pad.y,
              jump: keys.has("Space") || pad.jump,
              attack: keys.has("KeyX") || keys.has("Mouse0") || pad.attack,
              slide:
                keys.has("ControlLeft") ||
                keys.has("ControlRight") ||
                pad.slide,
              boost:
                keys.has("ShiftLeft") || keys.has("ShiftRight") || pad.boost,
            },
            this.presses,
          ),
          1 / 60,
        );
        for (const e of s.events) {
          this.audio.event(e);
          if (e.type === "boss-hit") {
            this.checkpoint = true;
            g.controller?.rumble(0.4, 120);
          }
        }
        this.accumulator -= 1 / 60;
      }
      if (this.checkpoint || s.time - (this.lastSave || 0) > 15) {
        this.checkpoint = false;
        this.lastSave = s.time;
        g.save().catch(() => g.ui.toast("Arena checkpoint could not save."));
      }
    }
    // Prepare the first visible frame before starting/resuming the audio clock.
    this.view?.frame(s, playing ? dt : 0);
    this.audio.frame(s, playing, playing || g.ui.screen === "biolizard-result");
    this.updateHud();
    if (
      ["victory", "defeat"].includes(s.stage) &&
      s.age > (s.stage === "victory" ? 7.2 : 2.5) &&
      g.ui.screen === "play"
    ) {
      g.running = false;
      this.audio.silenceEffects();
      this.resetInput();
      document.exitPointerLock?.();
      g.ui.setScreen(
        "biolizard-result",
        `<main class="dialog compact bio-dialog"><h2>${s.stage === "victory" ? "Biolizard defeated" : "Out of rings"}</h2><p>${s.stage === "victory" ? "The anomaly is stable. Shadow’s task is complete." : "Collect scattered rings after a hit. Slide under energy balls and collect scattered rings after a hit."}</p><button class="primary wide" data-bio="${s.stage === "victory" ? "return" : "retry"}">${s.stage === "victory" ? "Return to Overworld" : "Try Again"}</button><button data-bio="${s.stage === "victory" ? "retry" : "return"}">${s.stage === "victory" ? "Play Again" : "Return to Overworld"}</button><button data-action="encounters">Encounters</button><button data-bio="quit">Save and Quit</button></main>`,
      );
    }
  }
  updateHud() {
    const s = this.session,
      q = (selector) => this.hud.querySelector(selector);
    if (!s) return;
    const minutes = Math.floor(s.time / 60),
      seconds = Math.floor(s.time % 60);
    q("#bio-time").textContent =
      `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}:${String(Math.floor(s.time * 60) % 60).padStart(2, "0")}`;
    q("#bio-hits").textContent = `HITS ${String(s.hits).padStart(2, "0")} / 06`;
    q(".bio-controls").hidden = s.time > 16;
    q("#bio-rings").textContent = String(s.rings).padStart(3, "0");
    q(".bio-rings").classList.toggle("empty", s.rings === 0);
    q(".bio-enemy i").style.width = `${(s.hp / BIO.health) * 100}%`;
    q('[role="progressbar"]').setAttribute("aria-valuenow", s.hp);
    q(".bio-title").hidden = s.stage !== "intro";
    const target = this.view?.targetPoint;
    q(".bio-target").hidden = !target;
    if (target) {
      q(".bio-target").style.left = `${target.x}%`;
      q(".bio-target").style.top = `${target.y}%`;
      q(".bio-target small").textContent =
        target.kind === "rail"
          ? "GRIND"
          : target.kind === "core"
            ? "WEAK POINT"
            : "HOMING";
    }
    const text = {
      intro: ["RIFT IN TIME AND SPACE", "Shadow · The Biolizard"],
      chase: [
        "Keep moving",
        "Avoid its head and tail. Jump the water channels.",
      ],
      barrage: [
        s.slide
          ? "Slide under the energy ball"
          : "Watch its mouth · Get ready to slide",
        `Press Ctrl / ${this.padLabel("crouch")} · Slide`,
      ],
      exposed: [
        s.rail
          ? "Grind the life-support pipe"
          : s.player.y > 6
            ? "Homing Attack the red core"
            : "The pipe is exposed",
        "Jump near the head, then use Homing Attack on the glowing pipe.",
      ],
      eggs: [
        "Climb the pink targets",
        "Jump, then chain fresh Homing Attacks toward the back core.",
      ],
      gravity: [
        "Gravity is failing",
        "Use the pink targets to reach the core. Jump to float higher.",
      ],
      hit: ["Life support damaged", `${6 - s.hp} / 6 hits`],
      victory: ["Biolizard defeated", "Return to the Overworld"],
      defeat: ["Out of rings", "Try again or return safely"],
    }[s.stage];
    const glyph = (action) => this.padLabel(action);
    q(".bio-objective b").textContent = text[0];
    q(".bio-objective span").textContent = text[1]
      .replaceAll(" / A", ` / ${glyph("jump")}`)
      .replaceAll(" / B", ` / ${glyph("crouch")}`);
    q(".bio-controls").textContent =
      `WASD / Left stick · Move     Space / ${glyph("jump")} · Jump     X / ${glyph("attack")} · Homing     Ctrl / ${glyph("crouch")} · Slide     Esc / ${glyph("pause")} · Pause`;
  }
}
