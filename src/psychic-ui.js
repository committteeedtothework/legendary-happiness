import { PSYCHIC_BOSSES, PSYCHIC_BOSS_ATTACKS } from "./psychic-bosses.js";
import {
  PSYCHIC_ABILITIES,
  PSYCHIC_CASES,
  PSYCHIC_DISCIPLINES,
  PSYCHIC_EMOTIONS,
  PSYCHIC_KEY_CHOICES,
  PSYCHIC_MOBS,
  PSYCHIC_MOVE_ART,
} from "./psychic-data.js";
import {
  nearbyPsychicBoss,
  psychicEnabled,
  psychicMaxEnergy,
  psychicMoveset,
  psychicRank,
  psychicTransformLength,
} from "./psychic-state.js";
import { PSYCHIC_PAD_SLOTS, psychicSlotNumber } from "./psychic-controls.js";
import { buttonName, inputDevice } from "./input-prompts.js";
import { psychicAnomaly } from "./psychic-world.js";
import { psychicOffice, psychicSiteForSignal } from "./psychic-sites.js";
import { psychicSiteNames } from "./psychic-site-layouts.js";
import { skinPreview } from "./skins.js";

const label = (key) =>
  ({ Backquote: "`", Backslash: "\\", BracketLeft: "[", BracketRight: "]" })[
    key
  ] ||
  key?.replace("Key", "") ||
  "";
const action = (name, text) =>
  `<button class="secondary" data-action="psychic-${name}">${text}</button>`;

function caseJournal(g) {
  const s = g.player.psychic;
  const office = psychicOffice(g);
  const current = s && PSYCHIC_CASES[s.stage];
  return `
    ${
      office
        ? `<p class="psi-location">Office entrance · X ${office.x}, Z ${office.z - 4}</p>`
        : g.rules?.psychicSites !== false
          ? "<p>Explore open ground to find the office.</p>"
          : ""
    }
    ${
      !s
        ? `<blockquote>“If the window rattles and the wind’s stopped, write it down. We’ll take a look.”<cite>Reigen</cite></blockquote>
        ${action("consult", "Begin consultation")}`
        : `<section class="psi-case">
        <h3>${current?.name || "All cases closed"}</h3>
        <p>${current?.note || "Reigen has filed the last case. The field is open for training and exploration."}</p>
        <p class="psi-location">${current ? `Case ${s.stage + 1} of ${PSYCHIC_CASES.length}` : `${PSYCHIC_CASES.length} cases complete`}</p>
        <div class="psi-actions">
        ${current ? action("case", s.mission ? "Locate current case" : "Begin case") : ""}
        ${s.mission ? action("end-case", "End current case") : ""}
        ${s.stage === PSYCHIC_CASES.length && s.discipline === "reigen" && !s.borrowedUsed ? action("borrowed", "Accept borrowed power") : ""}
        </div>
      </section>`
    }`;
}

function moveKey(g, index, device) {
  if (device === "touch") return "";
  if (device === "controller") return buttonName(g, PSYCHIC_PAD_SLOTS[index]);
  return String(psychicSlotNumber(index));
}
function moveInstruction(g, device) {
  if (device === "touch")
    return "Hold a move on the bar, then release to cast.";
  if (device === "controller")
    return `Hold ${buttonName(g, "leftShoulder")} and press a move button. Release the move button to cast.`;
  return "Hold Shift and a number to charge. Release the number to cast.";
}
function escapeText(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
function controls(g, book) {
  const s = g.player.psychic;
  const keys = g.settings.psychicKeys;
  return `<details class="psi-controls"><summary>Controls and effects</summary><div class="psi-options">
    ${Object.entries({
      cast: "Quick-cast key",
      prev: "Previous quick cast",
      next: "Next quick cast",
      journal: "Open Abilities",
    })
      .map(
        ([key, name]) =>
          `<label>${name} <select data-psychic-binding="${key}">${PSYCHIC_KEY_CHOICES.map(
            (option) =>
              `<option value="${option}" ${keys[key] === option ? "selected" : ""}>${label(option)}</option>`,
          ).join("")}</select></label>`,
      )
      .join("")}
    <label>Quick-cast move <select data-psychic-default>${book
      .map(
        (id) =>
          `<option value="${id}" ${s.selected === id ? "selected" : ""}>${PSYCHIC_ABILITIES[id].name}</option>`,
      )
      .join("")}</select></label>
    <label>Effects <select data-psychic-vfx>${["low", "medium", "high", "ultra"]
      .map(
        (tier) =>
          `<option ${g.settings.psychicVfx === tier ? "selected" : ""}>${tier}</option>`,
      )
      .join("")}</select></label>
    <label>Psychic sounds <input type="checkbox" data-psychic-audio ${g.settings.psychicAudio ? "checked" : ""}></label>
    <label>Effects volume <input type="range" min="0" max="1" step=".05" value="${g.settings.psychicVolume ?? 0.72}" data-psychic-volume></label>
    <label>Boss music <input type="range" min="0" max="1" step=".05" value="${g.settings.psychicMusicVolume ?? 0.55}" data-psychic-music-volume></label>
    <label>Awakening flashes <input type="checkbox" data-psychic-flashes ${g.settings.psychicFlashes !== false ? "checked" : ""}></label>
    </div></details>`;
}

function abilityMenu(g, preview) {
  const s = g.player.psychic;
  if (!s)
    return `<p>Begin a consultation to unlock abilities.</p>${action("cases", "Open case journal")}`;
  const id = Object.hasOwn(PSYCHIC_DISCIPLINES, preview)
    ? preview
    : s.discipline;
  const spec = PSYCHIC_DISCIPLINES[id];
  const current = id === s.discipline;
  const unlocked = s.unlocked.includes(id);
  const borrowed = current && s.active?.kind === "borrowed";
  const book = current ? psychicMoveset(s) : spec.abilities;
  const unlockCase = PSYCHIC_CASES.find((entry) => entry.unlock === id);
  const device = inputDevice(g);
  const canSwitch = unlocked && !s.active && !s.held?.length;
  return `<div class="psi-dossier">
    <aside class="psi-roster" aria-label="Characters">
      ${Object.entries(PSYCHIC_DISCIPLINES)
        .map(
          ([key, character]) =>
            `<button class="psi-character" data-action="psychic-preview" data-psychic-id="${key}" aria-pressed="${key === id}" style="--character:${character.color}">
          <img src="${skinPreview(key === "mob" ? "mob_school" : key)}" alt="" aria-hidden="true">
          <span>${character.name}</span><small>${key === s.discipline ? "Active" : s.unlocked.includes(key) ? "" : "Locked"}</small>
        </button>`,
        )
        .join("")}
    </aside>
    <section class="psi-profile" data-discipline="${id}" style="--character:${spec.color}">
      <header class="psi-profile-header">
        <div class="psi-portrait" aria-hidden="true"><img src="${skinPreview(id === "mob" ? "mob_school" : id)}" alt=""></div>
        <div><h3>${spec.name}${borrowed ? " · Borrowed power" : ""}</h3>
          <p>${spec.description}</p>
          ${
            current
              ? `<span class="psi-rank">Rank ${psychicRank(s) + 1} · ${Math.floor(s.energy)} / ${psychicMaxEnergy(s)} energy</span>`
              : unlocked
                ? `<button class="psi-equip" data-action="psychic-discipline" data-psychic-id="${id}" ${canSwitch ? "" : "disabled"}>Use ${spec.name}’s moveset</button>`
                : `<p class="psi-location">Unlocked by completing ${unlockCase?.name || "the related case"}.</p>`
          }
        </div>
      </header>
      <div class="psi-move-tools">
        <p class="psi-instruction">${escapeText(moveInstruction(g, device))}</p>
        <label>Ability bar side <select data-psychic-dock>
          <option value="left" ${g.settings.psychicDock === "left" ? "selected" : ""}>Left</option>
          <option value="right" ${g.settings.psychicDock !== "left" ? "selected" : ""}>Right</option>
        </select></label>
      </div>
      <ul class="psi-moves">
        ${book
          .map((move, index) => {
            const ability = PSYCHIC_ABILITIES[move];
            const key = moveKey(g, index, device);
            const [, icon, type] = PSYCHIC_MOVE_ART[move];
            const cooldown = s.cooldowns?.[move] || 0;
            return `<li class="psi-move" data-kind="${type}">
              <div class="psi-card-title"><span class="psi-glyph" aria-hidden="true">${icon}</span>
              <strong>${ability.name}</strong>${key ? `<kbd>${escapeText(key)}</kbd>` : ""}</div>
              <p>${ability.hint}</p>
              <div class="psi-card-footer"><span>${ability.cost ? `${ability.cost} energy · ` : ""}${(ability.delay / 20).toFixed(2).replace(/0$/, "")}s cooldown</span>
              ${
                current
                  ? `<span class="psi-mastery">Mastery ${Math.min(4, Math.floor((s.mastery?.[move] || 0) / 5))}/4</span>
              <button class="psi-cast" data-action="psychic-quick" data-psychic-id="${move}" aria-label="Cast ${ability.name}" ${cooldown || s.charging ? "disabled" : ""}>Cast</button>`
                  : ""
              }</div>
            </li>`;
          })
          .join("")}
      </ul>
    </section>
    </div>
    <div class="psi-actions psi-safety">${action("suppress", "Steady emotions")}${action("cancel", "Cancel active abilities")}</div>
    ${controls(g, psychicMoveset(s))}`;
}

export function psychicMenuContent(g, tab = "cases", preview) {
  const allowed = psychicEnabled(g);
  const title = tab === "abilities" ? "Abilities" : "Spirits and Such";
  return `<main class="dialog psi-office">
    <div class="psi-heading"><h2>${title}</h2><button class="psi-close" data-action="back" aria-label="Back">×</button></div>
    <nav class="psi-tabs" aria-label="Spirits and Such">
      <button data-action="psychic-cases" aria-pressed="${tab === "cases"}">Case journal</button>
      <button data-action="psychic-abilities" aria-pressed="${tab === "abilities"}">Abilities</button>
    </nav>
    ${
      !allowed
        ? "<p>Enable Psychic Encounters in World Options and visit the present Overworld.</p>"
        : tab === "abilities"
          ? abilityMenu(g, preview)
          : caseJournal(g)
    }
    <button class="psi-done" data-action="back">Done</button>
  </main>`;
}

function updateBar(g, bar, s, color) {
  if (!bar) return;
  bar.hidden = !s;
  if (!s) return;
  const device = inputDevice(g);
  const book = psychicMoveset(s);
  const keys = book.map((_, index) => moveKey(g, index, device));
  const modifier =
    device === "controller"
      ? buttonName(g, "leftShoulder")
      : device === "keyboard"
        ? "Shift"
        : "";
  const name =
    s.active?.kind === "borrowed"
      ? "Reigen · Borrowed power"
      : PSYCHIC_DISCIPLINES[s.discipline].name;
  const signature = [name, device, modifier, ...book, ...keys].join("|");
  if (bar.dataset.moves !== signature) {
    bar.dataset.moves = signature;
    bar.dataset.device = device;
    bar.dataset.discipline = s.discipline;
    bar.innerHTML = `<header><strong>${name}</strong>${modifier ? `<kbd class="psi-modifier">${escapeText(modifier)} +</kbd>` : ""}</header><div class="psi-slots">${book
      .map((id, index) => {
        const [short, icon, type] = PSYCHIC_MOVE_ART[id];
        return `<button tabindex="-1" class="psi-slot" data-kind="${type}" data-psychic-slot="${id}" aria-label="${PSYCHIC_ABILITIES[id].name}" title="${PSYCHIC_ABILITIES[id].name}">
          <i class="psi-glyph" aria-hidden="true">${icon}</i><span>${short}</span>
          ${keys[index] ? `<kbd>${escapeText(keys[index])}</kbd>` : ""}<small></small>
        </button>`;
      })
      .join("")}</div>`;
  }
  bar.style.setProperty("--psi", color);
  for (const button of bar.querySelectorAll(".psi-slot")) {
    const id = button.dataset.psychicSlot;
    const cooldown = s.cooldowns?.[id] || 0;
    const charging = s.chargingAbility === id || g.psychicInput?.id === id;
    const active =
      (id === "flight" && s.flight) ||
      (id === "reinforce" && s.reinforce) ||
      (id === "grip" && s.held?.length) ||
      (id === "bend" && s.bend > 0) ||
      (id === "backdraft" && s.breakthrough > 0) ||
      (id === "redGuard" && s.redGuard && s.guard > 0) ||
      (["barrier", "umbrella"].includes(id) && s.guard > 0);
    button.classList.toggle("charging", charging);
    button.classList.toggle("cooling", cooldown > 0);
    button.classList.toggle("sustained", !!active);
    button.style.setProperty(
      "--progress",
      charging ? (s.charge || 0) / 28 : cooldown / PSYCHIC_ABILITIES[id].delay,
    );
    const text = cooldown ? (Math.ceil(cooldown / 2) / 10).toFixed(1) : "";
    if (button.lastElementChild.textContent !== text)
      button.lastElementChild.textContent = text;
  }
}

function updateBossHUD(panel, boss) {
  panel.hidden = !boss;
  if (!boss) {
    delete panel.dataset.state;
    return;
  }
  const phase = boss.psiPhase || 1;
  const health = Math.ceil((100 * boss.hp) / boss.maxHp);
  const profile = PSYCHIC_BOSSES[boss.type];
  const spec = PSYCHIC_MOBS[boss.type];
  const warning =
    boss.psiWindup > 0 ? PSYCHIC_BOSS_ATTACKS[boss.psiPattern] : null;
  const recovering = !warning && boss.psiCooldown > 6 && boss.psiStrike <= 0;
  const signature = [boss.id, phase, health, warning?.name, recovering].join(
    "|",
  );
  if (panel.dataset.state === signature) return;
  panel.dataset.state = signature;
  panel.dataset.boss = boss.type;
  panel.dataset.warning = !!warning;
  panel.style.setProperty("--boss-ink", spec.color);
  panel.innerHTML = `<header><div><small>${profile.field}</small><strong>${spec.name}</strong></div>
    <span>${profile.phases[phase - 1]}</span></header>
    <progress aria-label="Psychic boss health" value="${health}" max="100"></progress>
    ${
      warning
        ? `<div class="psi-warning"><strong>${warning.name}</strong><span>${warning.hint}</span></div>`
        : recovering
          ? "<div class='psi-warning'><span>Opening to attack</span></div>"
          : ""
    }`;
}

export function updatePsychicHUD(ui) {
  const g = ui.game;
  const s = psychicEnabled(g) ? g.player.psychic : null;
  const panel = ui.hud.querySelector("#psychic-hud");
  if (!panel) return;
  updateBossHUD(
    ui.hud.querySelector("#psychic-boss-hud"),
    nearbyPsychicBoss(g),
  );
  panel.hidden = !s;
  panel.parentElement.dataset.dock =
    g.settings.psychicDock === "left" ? "left" : "right";
  const flash = ui.hud.querySelector("#psychic-flash");
  const age =
    s?.active && psychicTransformLength[s.active.kind] - s.active.ticks;
  const intensity =
    g.settings.psychicFlashes && s?.active && age >= 0 && age < 8
      ? 0.16 * (1 - age / 8)
      : 0;
  if (flash) flash.style.opacity = intensity;
  const spec = s && PSYCHIC_DISCIPLINES[s.discipline];
  const color = s?.active ? PSYCHIC_EMOTIONS[s.active.mood][1] : spec?.color;
  updateBar(g, ui.hud.querySelector("#psychic-abilities"), s, color);
  if (!spec) return;
  const energy = Math.floor(s.energy);
  const awakening =
    s.active?.kind === "unknown"
      ? "???%"
      : s.active?.kind === "borrowed"
        ? "1000% · Gratitude"
        : s.active?.kind === "overload"
          ? "Overload"
          : s.active?.kind === "hundred"
            ? `100% · ${PSYCHIC_EMOTIONS[s.active.mood][0]}`
            : `${Math.floor(s.pressure)}%`;
  const reserve = s.discipline === "toichiro" ? Math.floor(s.reserve) : null;
  const status = s.rest
    ? "Recovering"
    : s.held?.length
      ? "Lifted · cast again to throw"
      : s.flight
        ? "Flight"
        : s.bend > 0
          ? "Light bent"
          : s.detect > 0
            ? "Spirit detection"
            : "";
  const survey = s.detect ? psychicAnomaly(g) : null;
  const landmark = survey && psychicSiteForSignal(g, survey);
  const signature = [
    s.discipline,
    energy,
    psychicMaxEnergy(s),
    awakening,
    reserve,
    status,
    survey?.id,
    landmark?.kind,
  ].join("|");
  if (panel.dataset.state === signature) return;
  panel.dataset.state = signature;
  panel.classList.toggle("psychic-awakened", !!s.active);
  panel.style.setProperty("--psi", color);
  panel.innerHTML = `<div class="psi-meter"><span>${status || "Psychic energy"}</span><strong>${awakening}</strong></div>
    <progress aria-label="Psychic energy" value="${energy}" max="${psychicMaxEnergy(s)}"></progress>
    ${reserve === null ? "" : `<small>Stored power · ${reserve}%</small>`}
    ${
      landmark
        ? `<small>${psychicSiteNames[landmark.kind]} · ${landmark.x}, ${landmark.z - 4}</small>`
        : survey
          ? `<small>Signal · ${Math.floor(survey.x)}, ${Math.floor(survey.z)}</small>`
          : ""
    }
`;
}
