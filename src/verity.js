import {
  VERITY,
  danceLocked,
  scoreVerityStep,
  VERITY_KEYS,
  nextVerityBeat,
  verityNoteIndex,
  verityHitBeat,
  verityStickStep,
  verityBeat,
  verityBeatCount,
  verityBeatTime,
} from "./verity-simulation.js";
import { VerityMusic } from "./verity-music.js";
import { buttonName, inputDevice } from "./input-prompts.js";
import "./verity.css";

const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
export class VerityEncounter {
  constructor(game) {
    this.g = game;
    this.heldKeys = new Set();
    this.touchPointers = new Map();
    addEventListener("keyup", (e) => this.heldKeys.delete(e.code));
    addEventListener("blur", () => {
      this.heldKeys.clear();
      this.touchPointers.clear();
      this.touch
        ?.querySelectorAll(".held")
        .forEach((button) => button.classList.remove("held"));
    });
    this.hud = document.createElement("section");
    this.hud.id = "verity-hud";
    this.hud.hidden = true;
    this.hud.innerHTML = `<h2>Lord Verity</h2><div class="verity-phase"></div><div class="verity-notes"></div><div class="verity-feedback" aria-live="polite"></div><progress max="${VERITY.beats}" value="0" aria-label="Moves completed"></progress><div class="verity-score"></div>`;
    this.media = document.createElement("aside");
    this.media.id = "verity-song";
    this.media.hidden = true;
    this.media.setAttribute("aria-label", "Lord Verity song");
    this.mediaControls = document.createElement("div");
    this.mediaControls.id = "verity-song-controls";
    this.mediaControls.hidden = true;
    this.mediaControls.innerHTML = '<button type="button">Play Song</button>';
    this.mediaControls.querySelector("button").onclick = () => {
      game.audio.unlock();
      if (this.music.state === "error") this.settings();
      else this.music.play();
    };
    document
      .querySelector("#app")
      .append(this.hud, this.media, this.mediaControls);
    this.music = new VerityMusic(game, this.media);
    this.touch = document.createElement("div");
    this.touch.id = "verity-touch";
    this.touch.hidden = true;
    for (const [step, text] of [
      ["left", "←"],
      ["kick", "↑"],
      ["right", "→"],
      ["clap", "↓"],
    ]) {
      const b = document.createElement("button");
      b.textContent = text;
      b.type = "button";
      b.setAttribute("aria-label", step === "kick" ? "up" : step === "clap" ? "down" : step);
      b.onpointerdown = (e) => {
        e.preventDefault();
        if (this.touchPointers.has(step)) return;
        this.touchPointers.set(step, e.pointerId);
        e.stopPropagation();
        game.audio.unlock();
        game.touch?.activate();
        b.classList.add("held");
        b.setPointerCapture?.(e.pointerId);
        this.input(step, e.timeStamp);
      };
      for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
        b.addEventListener(event, (e) => {
          if (e.pointerId !== this.touchPointers.get(step)) return;
          this.touchPointers.delete(step);
          b.classList.remove("held");
        });
      this.touch.append(b);
    }
    document.querySelector("#app").append(this.touch);
  }
  get active() {
    return (
      this.g.active &&
      this.g.player.health > 0 &&
      !this.g.player.multiplayerAway &&
      this.g.dimension === "overworld" &&
      !this.g.giganto?.active &&
      danceLocked(this.g.player)
    );
  }
  handleKey(e) {
    if (!this.active || !this.g.running) return false;
    if (e.code === "Escape") return false;
    e.preventDefault();
    const fresh = !e.repeat && !this.heldKeys.has(e.code);
    this.heldKeys.add(e.code);
    if (fresh && VERITY_KEYS[e.code])
      this.input(VERITY_KEYS[e.code], e.timeStamp);
    return true;
  }
  controller(r, edge) {
    if (!this.active || !this.g.running) return false;
    if (edge("pause")) {
      this.g.pause();
      return true;
    }
    for (const [action, step] of [
      ["left", "left"],
      ["right", "right"],
      ["up", "kick"],
      ["down", "clap"],
      ["jump", "clap"],
    ])
      if (edge(action)) this.input(step);
    const stick = verityStickStep(r.move, this.stickStep);
    if (stick && !this.stickStep) this.input(stick);
    this.stickStep = stick;
    return true;
  }
  input(step, pressedAt = performance.now()) {
    if (!this.active || !this.g.running) return false;
    const d = this.g.player.verityDance;
    const now = performance.now();
    const eventTime =
      Number.isFinite(pressedAt) && Math.abs(pressedAt - now) < 1000
        ? pressedAt
        : now;
    const time =
      (this.renderDance?.time ?? d.time) +
      (eventTime - (this.renderedAt ?? eventTime)) / 1000;
    if (verityHitBeat(d, step, time) < 0) {
      if (d.phase === "dance" && verityNoteIndex(d) < verityBeatCount(d)) {
        const expected = VERITY.steps[verityNoteIndex(d) % VERITY.steps.length];
        const offset = d.choreography === 1 ? 0 : VERITY.beatOffset;
        const error = time - verityBeatTime(d, Math.round((time - offset) / verityBeat(d)));
        this.inputFeedback = { text: step !== expected ? "FOLLOW THE HIGHLIGHTED INPUT" : error < 0 ? "EARLY" : "LATE", until: now + 450 };
      }
      return false;
    }
    this.inputFeedback = null;
    if (this.g.multiplayer?.isGuest)
      return this.g.multiplayer.command("verity", { step, time });
    const ok = scoreVerityStep(this.g, this.g.player, step, time);
    if (ok) this.g.audio?.tone?.("place", "gold_block");
    return ok;
  }
  frame(dt) {
    const g = this.g,
      active = this.active,
      d = g.player.verityDance;
    if (active && this.id !== d.id) {
      this.id = d.id;
      this.stickStep = verityStickStep(g.controller?.raw?.move, null);
      g.resetControls();
      this.music.begin(d.id, {
        deferPlay: d.choreography === 2 && d.phase === "arrival",
        resumeAt:
          (g.world.settlements?.["lord-verity"]?.active?.age || 0) >
          VERITY.arrival
            ? g.world.settlements["lord-verity"].active.age - (d.choreography === 2 ? VERITY.arrival : 0)
            : 0,
      });
      this.musicLoadingAt = performance.now();
      g.mouseDown = g.rightMouseDown = false;
      g.mining = 0;
      g.audio.music?.silence();
      g.jukebox?.audio?.pause();
    }
    if (!g.running)
      this.stickStep = verityStickStep(g.controller?.raw?.move, this.stickStep);
    document.querySelector("#app").classList.toggle("verity-dancing", active);
    this.mediaControls.querySelector("button").textContent =
      this.music.state === "error" ? "Music Options" : "Play Song";
    this.hud.hidden = !active;
    this.touch.hidden = !active || !g.running || inputDevice(g) !== "touch";
    this.music.deferPlay = active && d.choreography === 2 && d.phase === "arrival";
    this.music.update(active, g.running && g.ui.screen === "play" && !this.music.deferPlay);
    this.media.hidden =
      !active ||
      !g.running ||
      g.ui.screen !== "play" ||
      this.music.mode !== "youtube" ||
      !this.music.player;
    this.mediaControls.hidden =
      !active ||
      !["blocked", "error", "paused"].includes(this.music.state) ||
      !g.settings.musicEnabled;
    if (!active) {
      this.id = null;
      this.renderDance = null;
      return;
    }
    if (this.lastTime !== d.time || this.lastPhase !== d.phase) {
      this.lastTime = d.time;
      this.lastPhase = d.phase;
      this.visualTime = d.time;
    } else if (g.running)
      this.visualTime = Math.min(
        d.time + 0.1,
        (this.visualTime || d.time) + dt,
      );
    if (d.phase === "dance" && d.choreography === 2 && this.music.mode === "supplied" &&
        this.music.state === "playing" && !this.music.media?.paused && Number.isFinite(this.music.media?.currentTime))
      this.visualTime = this.music.media.currentTime;
    this.renderDance = { ...d, time: this.visualTime };
    this.renderedAt = performance.now();
    const phase = this.hud.querySelector(".verity-phase");
    phase.textContent =
      d.phase === "arrival" ? "READY" : d.phase === "bow" ? "COMPLETE" : "";
    const count = verityBeatCount(d);
    const beat = Math.min(count - 1, nextVerityBeat(this.renderDance));
    const note = verityNoteIndex(d);
    this.hud.style.setProperty(
      "--verity-timing",
      String(
        Math.max(
          0,
          1 - Math.abs(verityBeatTime(d, beat) - this.visualTime) / VERITY.good,
        ),
      ),
    );
    const device = inputDevice(g),
      signature = device + (g.controller?.family || "") + ":" + note;
    if (signature !== this.signature) {
      this.signature = signature;
      const controls =
        device === "controller"
          ? {
              left: buttonName(g, "left"),
              right: buttonName(g, "right"),
              kick: buttonName(g, "up"),
              clap: `${buttonName(g, "down")} / ${buttonName(g, "jump")}`,
            }
          : device === "touch"
            ? { left: "←", right: "→", kick: "↑", clap: "↓" }
            : { left: "A / ←", right: "D / →", kick: "W / ↑", clap: "S / ↓" };
      this.hud.querySelector(".verity-notes").innerHTML = Array.from(
        { length: 4 },
        (_, i) => {
          const step = VERITY.steps[(note + i) % VERITY.steps.length];
          return `<span class="verity-note ${i ? "" : "current"}"><b>${esc(controls[step])}</b><small>${step === "kick" ? "Up" : step === "clap" ? "Down" : step === "left" ? "Left" : "Right"}</small></span>`;
        },
      ).join("");
    }
    this.hud.querySelector("progress").max = count;
    this.hud.querySelector("progress").value = Math.min(count, note);
    this.hud.querySelector(".verity-notes").hidden = note >= count;
    this.hud.querySelector(".verity-feedback").textContent =
      this.inputFeedback?.until > performance.now() ? this.inputFeedback.text : d.feedbackUntil > d.time ? d.feedback || "" : "";
    this.hud.querySelector(".verity-score").textContent =
      `${d.score || 0} / ${count * 2}`;
    if (note >= count) phase.textContent = "COMPLETE";
  }
  authoritativeAge(record) {
    const music = this.music;
    if (record.choreography !== 2 || record.phase !== "dance" || this.id !== record.id ||
        !this.g.running || music.mode !== "supplied" || !this.g.settings.musicEnabled || music.volume() <= 0) return null;
    if (music.state === "loading" && performance.now() - this.musicLoadingAt < 8000) return record.age;
    if (music.media?.ended) return VERITY.arrival + VERITY.songDuration;
    if (music.state === "playing" && !music.media?.paused && Number.isFinite(music.media?.currentTime))
      return VERITY.arrival + Math.min(VERITY.songDuration, music.media.currentTime);
    return null;
  }
  clear() {
    document.querySelector("#app").classList.remove("verity-dancing");
    this.music.stop();
    this.id = null;
    this.inputFeedback = null;
    this.heldKeys.clear();
    this.touchPointers.clear();
    this.touch
      .querySelectorAll(".held")
      .forEach((button) => button.classList.remove("held"));
    this.stickStep = null;
    this.hud.hidden = this.touch.hidden = this.mediaControls.hidden = true;
    this.g.renderer.verityVisuals?.clear();
  }
  settings() {
    const g = this.g,
      m = g.settings.verityMusic || "supplied";
    g.pause();
    g.ui.setScreen(
      "verity-settings",
      `<main class="dialog compact"><h2>Lord Verity</h2><label>Music<select id="verity-music"><option value="supplied" ${m === "supplied" ? "selected" : ""}>Soundtrack</option><option value="youtube" ${m === "youtube" ? "selected" : ""}>YouTube · Horror Skunx</option><option value="local" ${m === "local" ? "selected" : ""}>Local MP3</option><option value="off" ${m === "off" ? "selected" : ""}>Off</option></select></label><label>Choose MP3<input id="verity-mp3" type="file" accept="audio/mpeg,.mp3"></label><p id="verity-file-status" role="status"></p><p class="fine">YouTube needs an internet connection. Imported music stays on this device.</p><button class="primary wide" data-action="back">Done</button></main>`,
    );
    g.ui.overlay.querySelector("#verity-music").onchange = (e) => {
      g.settings.verityMusic = e.target.value;
      g.ui.saveSettings();
      this.clear();
    };
    g.ui.overlay.querySelector("#verity-mp3").onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const status = g.ui.overlay.querySelector("#verity-file-status");
      try {
        await this.music.library.put("lord-verity", file);
        g.settings.verityMusic = "local";
        g.ui.saveSettings();
        g.ui.overlay.querySelector("#verity-music").value = "local";
        status.textContent = "MP3 ready.";
        this.clear();
      } catch (error) {
        status.textContent = error.message;
      }
    };
  }
}
