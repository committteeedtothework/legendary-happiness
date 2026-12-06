"use strict";
const api = window.dcsmcraftLauncher;
let state = { catalog: [], installations: [], tasks: [] },
  view = "play",
  filter = "",
  only = "all",
  chosenTag = null,
  patchTag = null,
  lastTask = null,
  working = false;
const $ = (s) => document.querySelector(s),
  escape = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
const date = (s) =>
  s
    ? new Intl.DateTimeFormat(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      }).format(new Date(s))
    : "";
const bytes = (n) =>
  n ? (n / 1024 / 1024).toFixed(n > 100 * 1024 ** 2 ? 0 : 1) + " MB" : "";
function latest() {
  return state.catalog.find((r) => !r.prerelease) || state.catalog[0];
}
function selectedRelease() {
  return state.catalog.find((r) => r.tag === chosenTag) || latest();
}
function selectedInstall() {
  return (
    state.installations.find(
      (i) => i.id === state.selected && i.tag === chosenTag,
    ) || state.installations.find((i) => i.tag === chosenTag)
  );
}
function toast(message) {
  if (
    /net::|fetch failed|ECONN|ENOTFOUND|Failed to fetch/i.test(String(message))
  )
    message =
      "Could not connect to GitHub. Your installed versions remain available.";
  if (/EISDIR|EPERM|EACCES|ENOENT/i.test(String(message)))
    message =
      "The game could not be installed. Check disk space and folder access, then retry.";
  $("#toast").textContent = message;
  $("#toast").hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => ($("#toast").hidden = true), 6500);
}
async function run(fn) {
  try {
    return await fn();
  } catch (e) {
    toast(e.message || String(e));
    return null;
  }
}
function formatNotes(raw) {
  const lines = String(
    raw || "No patch notes are available for this release.",
  ).split("\n");
  let list = false;
  const inline = (s) =>
    escape(s)
      .replace(
        /\[([^\]]+)\]\((https:\/\/(?:github\.com|raw\.githubusercontent\.com)\/[^\s)]+)\)/g,
        '<a href="$2" data-external="$2">$1</a>',
      )
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
      .replace(/`([^`]+)`/g, "<code>$1</code>");
  let html = "";
  for (const l of lines) {
    const bullet = /^\s*[-*]\s+/.test(l);
    if (list && !bullet) {
      html += "</ul>";
      list = false;
    }
    if (bullet) {
      if (!list) {
        html += "<ul>";
        list = true;
      }
      html += "<li>" + inline(l.replace(/^\s*[-*]\s+/, "")) + "</li>";
    } else if (/^#{1,3}\s/.test(l)) {
      const level = l.match(/^#+/)[0].length === 1 ? 2 : 3;
      html += `<h${level}>${inline(l.replace(/^#+\s*/, ""))}</h${level}>`;
    } else if (l.trim()) html += "<p>" + inline(l) + "</p>";
  }
  if (list) html += "</ul>";
  return html;
}
function renderFooter() {
  const current = selectedRelease(),
    install = selectedInstall();
  $("#release-picker").innerHTML = state.catalog
    .map(
      (r) =>
        `<option value="${escape(r.tag)}" ${r.tag === current?.tag ? "selected" : ""}>${r.tag === latest()?.tag ? "Latest release · " : ""}${escape(r.version)}</option>`,
    )
    .join("");
  $("#selected-state").textContent = install?.running
    ? "Game running"
    : install?.installed
      ? "Installed · Ready to play"
      : current?.downloads?.length
        ? "Ready to install"
        : "Download unavailable";
  $("#player-name").textContent = state.playerName || "Explorer";
  const busy = !!state.tasks.length || working;
  $("#play-button").disabled = busy || !!install?.running || !current;
  $("#play-button").classList.toggle("long", !install?.installed && !busy);
  $("#play-button").textContent = busy
    ? "DOWNLOADING"
    : install?.running
      ? "RUNNING"
      : install?.installed
        ? "PLAY"
        : "INSTALL & PLAY";
  $("#connection").textContent = state.offline
    ? "Offline · Installed versions available"
    : "";
  $("#version-count").textContent = state.catalog.length + " releases";
  $("#launcher-version").textContent = state.launcherVersion || "1.0.0";
}
function page(title, sub, body, action = "") {
  return `<section class="page"><div class="page-head"><div><h1>${title}</h1><p>${sub}</p></div>${action}</div>${body}</section>`;
}
function render() {
  document
    .querySelectorAll("[data-view]")
    .forEach((b) =>
      b.classList.toggle(
        "active",
        b.dataset.view === view ||
          (b.closest(".side-nav") &&
            b.dataset.view === "play" &&
            ["patches", "faq"].includes(view)),
      ),
    );
  const r = selectedRelease();
  if (view === "play")
    $("#content").innerHTML =
      `<section class="hero"><div class="hero-logo">DCSMCRAFT<div class="hero-edition">YOUR WORLD. EVERY ERA.</div></div><span class="hero-tag">${escape(r?.version || "VERSION LIBRARY")}</span><div class="hero-story"><span class="eyebrow">Build. Explore. Travel through time.</span><h1>Past. Present. Future.</h1><p>Build and explore prehistoric jungles, the present-day Overworld and neon cities.</p><button data-view="patches">What’s new →</button></div></section>`;
  else if (view === "installations") {
    const versions = `<div class="toolbar"><input id="version-search" aria-label="Search versions" placeholder="Search versions or installations" value="${escape(filter)}"><select id="version-filter" aria-label="Version filter"><option value="all">All releases</option><option value="installed" ${only === "installed" ? "selected" : ""}>Installed</option></select></div><div id="version-rows" class="version-list"></div>`;
    $("#content").innerHTML = page(
      "Installations",
      "Keep your favorite versions. Each installation has its own worlds.",
      versions,
      '<button class="primary" data-action="create">New installation</button>',
    );
    renderRows();
  } else if (view === "patches") {
    const release = state.catalog.find((x) => x.tag === patchTag) || r;
    $("#content").innerHTML = page(
      "Patch Notes",
      "See what changed in each release.",
      `<select class="patch-select" id="patch-picker" aria-label="Patch notes version">${state.catalog.map((x) => `<option value="${escape(x.tag)}" ${x.tag === release?.tag ? "selected" : ""}>DCSMCRAFT ${escape(x.version)}</option>`).join("")}</select><article class="release-notes">${formatNotes(release?.notes)}</article>`,
    );
  } else if (view === "faq")
    $("#content").innerHTML = page(
      "Help & FAQ",
      "Your worlds, versions and downloads in one place.",
      `<div class="faq-card"><h2>Playing offline</h2><p>Installed versions stay available offline. Connect to download a version, check for updates, or use online multiplayer.</p></div><div class="faq-card"><h2>New updates</h2><p>The launcher checks the official GitHub releases when it opens. New versions appear in the library automatically. Your installed versions stay available.</p></div><div class="faq-card"><h2>Worlds and older versions</h2><p>Every installation keeps a separate world folder. Use the game’s world backup export and import to transfer a world. Keep a backup before trying it in an older version.</p></div><div class="faq-card"><h2>Existing desktop worlds</h2><p>Your previous desktop and browser saves stay in their original profiles. Open the previous game, export a world backup, then import it into your chosen installation.</p></div><div class="faq-card"><h2>Historical versions</h2><p>Recent releases use their original portable app. Older releases use their exact archived game files with a bundled runtime and a dedicated game executable.</p></div><div class="faq-card"><h2>Removing a download</h2><p>Remove a game’s downloaded files from Installations. Its world folder stays on your computer, ready for a reinstall.</p></div>`,
    );
  else if (view === "settings")
    $("#content").innerHTML = page(
      "Settings",
      "Choose how your launcher works.",
      `<div class="settings-grid"><label>Player name <input id="name-setting" type="text" maxlength="24" value="${escape(state.playerName || "Explorer")}"></label><label><input type="checkbox" id="auto-setting" ${state.checkOnStartup ? "checked" : ""}> Check for new versions when the launcher starts</label><div><button class="secondary" data-action="library-folder">Open launcher folder</button> <button class="secondary" data-action="refresh">Check for updates</button></div><p class="settings-note">Launcher ${escape(state.launcherVersion || "1.0.0")} · Windows x64<br>Game downloads come from the official DCSMCRAFT GitHub repository.</p></div>`,
    );
  else
    $("#content").innerHTML = page(
      "DCSMCRAFT News",
      "The latest from your world.",
      `<div class="news-grid">${state.catalog
        .slice(0, 6)
        .map(
          (x) =>
            `<article class="news-card"><span class="eyebrow">${date(x.publishedAt)}</span><h2>${escape(x.name)}</h2><p>DCSMCRAFT ${escape(x.version)}</p><button data-patches="${escape(x.tag)}">Read the patch notes →</button></article>`,
        )
        .join("")}</div>`,
    );
  renderFooter();
}
function renderRows() {
  const rows = [];
  for (const r of state.catalog) {
    const installs = state.installations.filter((i) => i.tag === r.tag);
    const entries = installs.length ? installs : [null];
    for (const i of entries) {
      if (only === "installed" && !i?.installed) continue;
      if (
        filter &&
        !`${r.version} ${r.name} ${i?.name || ""}`
          .toLowerCase()
          .includes(filter.toLowerCase())
      )
        continue;
      rows.push(
        `<article class="version-row"><span class="block-icon"></span><div><span class="version-title">${escape(i?.name || "DCSMCRAFT " + r.version)}</span>${r.tag === latest()?.tag ? '<span class="badge">Latest</span>' : ""}<span class="version-meta">${escape(r.version)} · ${i?.running ? "Running" : i?.installed ? "Installed" : date(r.publishedAt) || "Archived release"}${i?.installed ? " · " + bytes(i.installRecord?.bytes) : ""}</span></div><div class="actions">${i?.installed ? `<button class="green" data-play="${escape(i.id)}" ${i.running ? "disabled" : ""}>${i.running ? "Running" : "Play"}</button><button data-worlds="${escape(i.id)}" title="Open world folder">Worlds</button><button data-remove="${escape(i.id)}" title="Remove downloaded game files">Remove</button>` : `<button class="green" data-install="${escape(i?.id || "")}" data-tag="${escape(r.tag)}" ${state.tasks.length ? "disabled" : ""}>Install</button>`}<button data-patches="${escape(r.tag)}" title="Read patch notes">Notes</button></div></article>`,
      );
    }
  }
  $("#version-rows").innerHTML =
    rows.join("") || '<div class="empty">No versions match your search.</div>';
}
function updateTransfer(e) {
  lastTask = e;
  $("#transfer-status").classList.toggle("error-status", e.state === "error");
  let message =
    e.error ||
    {
      downloading:
        "Downloading " +
        bytes(e.downloaded) +
        (e.total ? " / " + bytes(e.total) : ""),
      paused: "Download paused · " + bytes(e.downloaded),
      verifying: "Checking download…",
      installing: "Installing game files…",
      ready: "Installed · Ready to play",
      cancelled: "Download cancelled",
    }[e.state] ||
    "Ready to play";
  $("#transfer-status").textContent = message;
  $("#download-progress").style.width =
    e.state === "ready"
      ? "100%"
      : e.total
        ? Math.min(100, (e.downloaded / e.total) * 100) + "%"
        : e.state === "installing" || e.state === "verifying"
          ? "100%"
          : "0";
  $("#pause-button").hidden = !["downloading", "paused"].includes(e.state);
  $("#pause-button").textContent = e.state === "paused" ? "▶" : "Ⅱ";
  $("#pause-button").setAttribute(
    "aria-label",
    e.state === "paused" ? "Resume download" : "Pause download",
  );
  $("#cancel-button").hidden = !["downloading", "paused"].includes(e.state);
  if (e.error) toast(e.error);
}
async function ensure(tag, id) {
  if (id) return id;
  const existing = state.installations.find((x) => x.tag === tag);
  if (existing) return existing.id;
  const result = await api.create(tag);
  return result.id;
}
async function installOrPlay(tag, id, play) {
  if (working) return;
  working = true;
  renderFooter();
  try {
    const installation = await ensure(tag, id);
    await api.select(installation);
    if (play) await api.play(installation);
    else await api.install(installation);
  } finally {
    working = false;
    state = { ...state, ...(await api.state()) };
    render();
  }
}
function createDialog() {
  const d = $("#dialog");
  d.innerHTML = `<h2>New installation</h2><form id="create-form" class="form"><label>Name<input name="name" maxlength="60" placeholder="My DCSMCRAFT installation" autofocus></label><label>Version<select name="tag">${state.catalog.map((r) => `<option value="${escape(r.tag)}" ${r.tag === chosenTag ? "selected" : ""}>DCSMCRAFT ${escape(r.version)}</option>`).join("")}</select></label><p class="muted">This installation will keep its worlds in a separate folder.</p><div class="dialog-actions"><button type="button" class="secondary" data-action="close-dialog">Cancel</button><button class="primary" type="submit">Create installation</button></div></form>`;
  d.showModal();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("button,a");
  if (!b) return;
  if (b.dataset.view) {
    view = b.dataset.view;
    render();
    return;
  }
  if (b.dataset.patches) {
    patchTag = b.dataset.patches;
    view = "patches";
    render();
    return;
  }
  if (b.dataset.external) {
    e.preventDefault();
    run(() => api.external(b.dataset.external));
    return;
  }
  if (b.dataset.install !== undefined) {
    run(() => installOrPlay(b.dataset.tag, b.dataset.install, false));
    return;
  }
  if (b.dataset.play) {
    const i = state.installations.find((x) => x.id === b.dataset.play);
    chosenTag = i.tag;
    run(() => installOrPlay(i.tag, i.id, true));
    return;
  }
  if (b.dataset.worlds) {
    run(() => api.folder(b.dataset.worlds, "worlds"));
    return;
  }
  if (b.dataset.remove) {
    const id = b.dataset.remove,
      d = $("#dialog");
    d.innerHTML = `<h2>Remove this download?</h2><p>The game files will be removed. Your worlds and installation settings will stay on this computer.</p><div class="dialog-actions"><button class="secondary" data-action="close-dialog">Cancel</button><button class="primary" data-confirm-remove="${escape(id)}">Remove download</button></div>`;
    d.showModal();
    return;
  }
  if (b.dataset.confirmRemove) {
    $("#dialog").close();
    run(() => api.remove(b.dataset.confirmRemove));
    return;
  }
  const action = b.dataset.action;
  if (action === "play")
    run(() =>
      installOrPlay(selectedRelease().tag, selectedInstall()?.id, true),
    );
  if (action === "refresh")
    run(async () => {
      b.disabled = true;
      try {
        state = { ...state, ...(await api.refresh()) };
        render();
        toast("Version library is up to date.");
      } finally {
        b.disabled = false;
      }
    });
  if (action === "create") createDialog();
  if (action === "close-dialog") $("#dialog").close();
  if (action === "library-folder") run(() => api["library-folder"]());
  if (action === "pause" && lastTask)
    run(() =>
      api.control(
        lastTask.id,
        lastTask.state === "paused" ? "resume" : "pause",
      ),
    );
  if (action === "cancel" && lastTask)
    run(() => api.control(lastTask.id, "cancel"));
});
document.addEventListener("change", (e) => {
  if (e.target.id === "release-picker") {
    chosenTag = e.target.value;
    renderFooter();
    if (view === "play") render();
  }
  if (e.target.id === "version-filter") {
    only = e.target.value;
    renderRows();
  }
  if (e.target.id === "patch-picker") {
    patchTag = e.target.value;
    render();
  }
  if (e.target.id === "auto-setting")
    run(() => api.settings({ checkOnStartup: e.target.checked }));
  if (e.target.id === "name-setting")
    run(() => api.settings({ playerName: e.target.value }));
});
document.addEventListener("input", (e) => {
  if (e.target.id === "version-search") {
    filter = e.target.value;
    renderRows();
  }
});
document.addEventListener("submit", (e) => {
  if (e.target.id !== "create-form") return;
  e.preventDefault();
  const f = new FormData(e.target);
  run(async () => {
    const i = await api.create(f.get("tag"), f.get("name"));
    chosenTag = i.tag;
    $("#dialog").close();
    view = "installations";
    state = { ...state, ...(await api.state()) };
    render();
  });
});
api.onEvent((e) => {
  if (e.type === "library") {
    state = { ...state, ...e.library };
    if (!chosenTag) chosenTag = latest()?.tag;
    render();
  }
  if (e.type === "download") updateTransfer(e);
  if (e.type === "error" || e.type === "notice") toast(e.error || e.message);
});
run(async () => {
  state = await api.state();
  chosenTag =
    state.installations.find((i) => i.id === state.selected)?.tag ||
    latest()?.tag;
  render();
});
