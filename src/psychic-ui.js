import {
  PSYCHIC_ABILITIES,
  PSYCHIC_CASES,
  PSYCHIC_DISCIPLINES,
  PSYCHIC_EMOTIONS,
  PSYCHIC_KEY_CHOICES,
  PSYCHIC_MOBS,
} from "./psychic-data.js";
import {
  nearbyPsychicBoss,
  psychicEnabled,
  psychicMaxEnergy,
  psychicRank,
} from "./psychic-state.js";
import { psychicAnomaly } from "./psychic-world.js";
import { psychicOffice, psychicSiteForSignal } from "./psychic-sites.js";
import { psychicSiteNames } from "./psychic-site-layouts.js";

const label = (key) =>
  ({ Backquote: "`", Backslash: "\\", BracketLeft: "[", BracketRight: "]" })[
    key
  ] ||
  key?.replace("Key", "") ||
  "";
const action = (name, text, id) =>
  `<button class="secondary" data-action="psychic-${name}"${id ? ` data-psychic-id="${id}"` : ""}>${text}</button>`;
export function psychicMenuContent(g) {
  const s = g.player.psychic;
  const spec = s && PSYCHIC_DISCIPLINES[s.discipline];
  const book =
    s?.active?.kind === "borrowed"
      ? PSYCHIC_DISCIPLINES.mob.abilities
      : spec?.abilities;
  const current = s && PSYCHIC_CASES[s.stage];
  const allowed = psychicEnabled(g);
  const office = psychicOffice(g);
  const keys = g.settings.psychicKeys;
  const controls = Object.entries({
    cast: "Cast",
    prev: "Previous ability",
    next: "Next ability",
    journal: "Office",
  })
    .map(
      ([key, name]) =>
        `<label>${name} <select data-psychic-binding="${key}">${PSYCHIC_KEY_CHOICES.map((option) => `<option value="${option}" ${keys[key] === option ? "selected" : ""}>${label(option)}</option>`).join("")}</select></label>`,
    )
    .join("");
  const bindings = `<details><summary>Controls and effects</summary><div class="psi-options">${controls}
    <label>Effects <select data-psychic-vfx>${["low", "medium", "high", "ultra"].map((tier) => `<option ${g.settings.psychicVfx === tier ? "selected" : ""}>${tier}</option>`).join("")}</select></label>
    <label>Psychic sounds <input type="checkbox" data-psychic-audio ${g.settings.psychicAudio ? "checked" : ""}></label>
    <label>Effects volume <input type="range" min="0" max="1" step=".05" value="${g.settings.psychicVolume ?? 0.72}" data-psychic-volume></label>
    <label>Boss music <input type="range" min="0" max="1" step=".05" value="${g.settings.psychicMusicVolume ?? 0.55}" data-psychic-music-volume></label>
    <label>Awakening flashes <input type="checkbox" data-psychic-flashes ${g.settings.psychicFlashes !== false ? "checked" : ""}></label></div></details>`;
  return `<main class="dialog psi-office"><div class="dialog-top"><button class="close" data-action="back" aria-label="Back">×</button></div>
    <h2>Spirits and Such</h2>
    ${
      office
        ? `<p>Office entrance · X ${office.x}, Z ${office.z - 4}</p>`
        : allowed && g.rules?.psychicSites !== false
          ? "<p>Explore open ground to find the office.</p>"
          : ""
    }
    ${
      !allowed
        ? "<p>Enable Psychic Encounters in World Options and visit the present Overworld.</p>"
        : !s
          ? `<p>Reigen · “If the window rattles and the wind’s stopped, write it down. We’ll take a look.”</p>${action("consult", "Begin consultation")}`
          : `<section class="psi-case">
        <h3>${current?.name || "All cases closed"}</h3>
        <p>${current?.note || "Reigen has filed the last case. The field is open for training and exploration."}</p>
        ${current ? action("case", s.mission ? "Locate current case" : "Begin case") : ""}
        ${s.mission ? action("end-case", "End current case") : ""}
        ${s.stage === PSYCHIC_CASES.length && s.discipline === "reigen" && !s.borrowedUsed ? action("borrowed", "Accept borrowed power") : ""}
        <p>Case ${s.stage === PSYCHIC_CASES.length ? "complete" : s.stage + 1} of ${PSYCHIC_CASES.length} · Rank ${psychicRank(s) + 1} · Energy ${Math.floor(s.energy)}/${psychicMaxEnergy(s)}</p>
      </section>
      <section aria-label="Disciplines"><h3>Discipline</h3><div class="psi-grid">${Object.entries(
        PSYCHIC_DISCIPLINES,
      )
        .map(
          ([id, definition]) =>
            `<button class="secondary" data-action="psychic-discipline" data-psychic-id="${id}" aria-pressed="${s.discipline === id}" ${s.unlocked.includes(id) ? "" : "disabled"}>${definition.name}</button>`,
        )
        .join("")}</div><p>${spec.description}</p></section>
      <section aria-label="Abilities"><h3>Equip ability</h3><div class="psi-grid">${book
        .map(
          (id) =>
            `<button class="secondary" data-action="psychic-select" data-psychic-id="${id}" aria-pressed="${id === s.selected}">${PSYCHIC_ABILITIES[id].name}<small>${PSYCHIC_ABILITIES[id].hint}</small></button>`,
        )
        .join("")}</div>
        <p>Mastery ${Math.floor((s.mastery[s.selected] || 0) / 5)}/4 · Hold ${label(keys.cast)} to charge. ${label(keys.prev)} and ${label(keys.next)} switch abilities.</p>
        ${action("quick", "Cast selected ability")}${action("suppress", "Steady your emotions")}${action("cancel", "Cancel active abilities")}
      </section>`
    }
    ${bindings}<button class="primary wide" data-action="back">Done</button>
  </main>`;
}

export function updatePsychicHUD(ui) {
  const g = ui.game,
    s = g.player.psychic;
  const panel = ui.hud.querySelector("#psychic-hud");
  if (!panel) return;
  panel.hidden = !s || !psychicEnabled(g);
  const flash = ui.hud.querySelector("#psychic-flash");
  const duration = { hundred: 340, unknown: 280, borrowed: 320, overload: 125 };
  const age = s?.active && duration[s.active.kind] - s.active.ticks;
  const intensity =
    !panel.hidden &&
    g.settings.psychicFlashes &&
    s.active &&
    age >= 0 &&
    age < 8
      ? 0.16 * (1 - age / 8)
      : 0;
  if (flash) flash.style.opacity = intensity;
  if (panel.hidden) return;
  const ability = PSYCHIC_ABILITIES[s.selected];
  const spec = PSYCHIC_DISCIPLINES[s.discipline];
  if (!ability || !spec) return;
  const energy = Math.floor(s.energy);
  const pressure = Math.floor(s.pressure);
  const awakening =
    s.active?.kind === "unknown"
      ? "???%"
      : s.active?.kind === "borrowed"
        ? "1000% · Gratitude"
        : s.active?.kind === "overload"
          ? "Overload"
          : s.active?.kind === "hundred"
            ? `100% · ${PSYCHIC_EMOTIONS[s.active.mood][0]}`
            : `${pressure}%`;
  const status = s.rest
    ? "Recovering"
    : s.charge > 0
      ? "Charging"
      : s.cooldowns?.[s.selected] > 0
        ? `${(s.cooldowns[s.selected] / 20).toFixed(1)} s`
        : s.held?.length
          ? "Holding · cast to throw"
          : s.flight
            ? "Flight · Jump / Crouch"
            : s.detect > 0
              ? "Spirit detection"
              : "";
  const boss = nearbyPsychicBoss(g);
  const bossHp = boss ? Math.ceil((100 * boss.hp) / boss.maxHp) : 0;
  const survey = s.detect ? psychicAnomaly(g) : null;
  const landmark = survey && psychicSiteForSignal(g, survey);
  const signature = [
    s.discipline,
    s.selected,
    energy,
    awakening,
    status,
    s.charge,
    s.active?.kind,
    boss?.type,
    bossHp,
    survey?.id,
    landmark?.kind,
    g.settings.psychicKeys.cast,
  ].join("|");
  if (panel.dataset.state === signature) return;
  panel.dataset.state = signature;
  panel.classList.toggle("psychic-awakened", !!s.active);
  panel.style.setProperty(
    "--psi",
    s.active ? PSYCHIC_EMOTIONS[s.active.mood][1] : spec.color,
  );
  panel.innerHTML = `<div class="psi-meter"><span>${spec.name}</span><strong>${awakening}</strong></div>
    <progress aria-label="Psychic energy" value="${energy}" max="${psychicMaxEnergy(s)}"></progress>
    <div class="psi-meter"><span>${ability.name} · <kbd>${label(g.settings.psychicKeys.cast)}</kbd></span><span>${status}</span></div>
    ${s.charge ? `<progress aria-label="Ability charge" value="${s.charge}" max="28"></progress>` : ""}
    ${
      landmark
        ? `<small>${psychicSiteNames[landmark.kind]} · ${landmark.x}, ${landmark.z - 4}</small>`
        : survey
          ? `<small>Signal · ${Math.floor(survey.x)}, ${Math.floor(survey.z)}</small>`
          : ""
    }
    ${boss ? `<div class="psi-boss"><strong>${PSYCHIC_MOBS[boss.type].name}</strong><progress aria-label="Psychic boss health" value="${bossHp}" max="100"></progress></div>` : ""}`;
}
