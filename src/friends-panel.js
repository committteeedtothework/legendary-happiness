import {
  WORLD_PRIVACY,
  DEFAULT_SOCIAL_PREFERENCES,
} from "../server/social-protocol.mjs";

const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const button = (label, action, id = "", disabled = false) =>
  `<button type="button" data-social="${action}" data-id="${esc(id)}"${disabled ? " disabled" : ""}>${label}</button>`;
const row = (name, detail, actions = "") =>
  `<div class="friend-row"><span><b>${esc(name)}</b><small>${esc(detail)}</small></span>${actions}</div>`;
const list = (items, empty) =>
  items.join("") || `<p class="multiplayer-empty">${empty}</p>`;
const field = (label, name, current, values, labels) =>
  `<label>${label}<select name="${name}">${values
    .map(
      (value, i) =>
        `<option value="${value}"${current === value ? " selected" : ""}>${labels[i]}</option>`,
    )
    .join("")}</select></label>`;
const privacy = (label, value) =>
  field(label, "worldPrivacy", value, WORLD_PRIVACY, [
    "Private",
    "Invite Only",
    "Friends Only",
    "Friends of Friends",
    "Public",
  ]);
const statuses = {
  offline: "Offline",
  online: "Online",
  menu: "In Main Menu",
  singleplayer: "Playing Singleplayer",
  hosting: "Hosting a World",
  multiplayer: "Playing Multiplayer",
  joinable: "In a Joinable World",
  private: "In a Private World",
  away: "Away",
  dnd: "Do Not Disturb",
};
const tabs = {
  play: "Play Online",
  friends: "Friends",
  invitations: "Invitations",
  settings: "Multiplayer Settings",
  direct: "Direct Connect",
};
const expires = (date) =>
  "Expires " +
  new Date(date).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export class MultiplayerPanel {
  constructor(client) {
    this.client = client;
    this.game = client.game;
  }
  open({ invite = "", tab } = {}) {
    if (this.game.running) this.game.pause();
    this.tab =
      tab ??
      (invite || (!this.client.url && !this.game.multiplayer.connected)
        ? "direct"
        : "play");
    this.invite = invite;
    this.render();
    this.loadWorlds();
  }
  async loadWorlds() {
    if (this.game.active || this.tab !== "play") return;
    try {
      this.worlds = await this.game.store.list();
      this.update();
    } catch {
      this.progress("Saved worlds could not be listed.");
    }
  }
  update() {
    if (this.game.ui.screen !== "multiplayer" || this.busy) return;
    if (
      document.activeElement?.closest(
        ".online-multiplayer form, .account-restore, .online-multiplayer details",
      )
    ) {
      this.dirty = true;
      return;
    }
    if (this.tab === "direct") {
      const account = this.game.ui.overlay.querySelector(
        ".multiplayer-account",
      );
      if (account) account.innerHTML = this.account();
    } else this.render();
  }
  progress(message) {
    const status = this.game.ui.overlay.querySelector("#online-progress");
    if (status) status.textContent = message;
  }
  account() {
    const c = this.client;
    if (c.status === "online") return esc(c.state.profile?.username);
    if (c.status === "connecting") return "Signing in…";
    if (!c.url) return "Online service unavailable";
    if (c.identity?.registered)
      return `<form data-social-form="signin"><span>${esc(c.identity.username)}</span><button>Sign In</button></form>`;
    return `<form data-social-form="signin"><label>Username<input name="username" minlength="3" maxlength="20" pattern="[a-zA-Z][a-zA-Z0-9_]{2,19}" autocomplete="username" required></label><button>Create Account</button></form>`;
  }
  play() {
    const g = this.game,
      m = g.multiplayer,
      c = this.client;
    const online = c.status === "online";
    const worlds = (c.state.worlds || []).filter((w) => w.id !== m.room);
    const recent = c.state.recent || [];
    const saved = (this.worlds || [])
      .map((w) => `<option value="${esc(w.id)}">${esc(w.name)}</option>`)
      .join("");
    const worldChooser = g.active
      ? `<p>${esc(g.name)} · ${esc(g.mode)} · ${esc(g.difficulty)}</p>`
      : saved
        ? `<label>Saved World<select name="world" required>${saved}</select></label>`
        : '<p>Load or create a world to host.</p><button type="button" data-action="worlds">Saved Worlds</button>';
    return `${
      m.connected
        ? g.ui.multiplayerSession()
        : online
          ? `<section class="online-card"><h3>Host World</h3>
      <form data-social-form="host" class="online-grid">${worldChooser}
      ${privacy("World Access", c.state.preferences?.worldPrivacy || "friends")}
      <label>Maximum Players<input type="number" name="capacity" min="2" max="8" value="8" required></label>
      <label class="multiplayer-check"><input type="checkbox" name="whitelist">Require Whitelist</label>
      <button ${!g.active && !saved ? "disabled" : ""}>Open to Multiplayer</button></form>
      <small>This world stays open while you host.</small>
      ${g.active ? '<button type="button" data-action="world-rules">World Options</button>' : ""}
      </section>`
          : ""
    }
      ${
        online
          ? `
      <section class="online-card"><h3>Join by Invite Code</h3>
        <form data-social-form="code"><label>Invite Code<input name="code" maxlength="24" autocomplete="off" required></label><button>Join World</button></form></section>
      <section class="online-card"><h3>Public Worlds</h3>
        ${list(
          worlds.map((w) =>
            row(
              w.name,
              `${w.owner} · ${w.players}/${w.capacity} players`,
              button("Join World", "join-world", w.id),
            ),
          ),
          "No public worlds are open.",
        )}</section>
      <section class="online-card"><h3>Recently Played</h3>
        ${list(
          recent.map((w) =>
            row(
              w.name,
              w.room ? "Open" : "Unavailable",
              w.room ? button("Join World", "join-world", w.room) : "",
            ),
          ),
          "No recent worlds.",
        )}</section>`
          : ""
      }`;
  }
  friends() {
    const c = this.client,
      g = this.game,
      m = g.multiplayer;
    if (c.status !== "online") return "";
    const people = c.state.friends || [],
      requests = c.state.requests || [];
    return `<section class="online-card"><h3>Add Friend</h3>
      <form data-social-form="add"><label>Username or Player ID<input name="username" maxlength="36" autocomplete="off" required></label><button>Search</button></form>
      ${this.search ? row(this.search.username, this.search.id, button("Send Friend Request", "send-request", this.search.id) + button("Block", "block", this.search.id)) : ""}
      </section><section class="online-card"><h3>Friends</h3>
      ${list(
        [...people]
          .sort(
            (a, b) =>
              Number(b.online) - Number(a.online) ||
              a.username.localeCompare(b.username),
          )
          .map((p) =>
            row(
              p.username,
              statuses[p.presence] || "Offline",
              (p.world && p.world.id !== m.room
                ? button("Join World", "join-world", p.world.id)
                : p.requestRoom
                  ? button("Request Access", "request-access", p.requestRoom)
                  : "") +
                (g.active &&
                !m.isGuest &&
                (!m.connected || (m.online && m.online.privacy !== "private"))
                  ? button("Invite", "invite", p.id)
                  : "") +
                button("Remove", "remove", p.id) +
                button("Block", "block", p.id),
            ),
          ),
        "No friends yet.",
      )}
      </section><section class="online-card"><h3>Friend Requests</h3>
      ${list(
        requests.map((p) =>
          row(
            p.username,
            p.incoming ? "Incoming" : "Sent",
            p.incoming
              ? button("Accept", "accept", p.id) +
                  button("Decline", "decline", p.id)
              : button("Cancel Request", "cancel", p.id),
          ),
        ),
        "No pending requests.",
      )}</section>`;
  }
  invitations() {
    const c = this.client,
      m = this.game.multiplayer;
    if (c.status !== "online") return "";
    const liveCode =
      this.code &&
      this.code.room === m.room &&
      c.state.codes?.some((candidate) => candidate.id === this.code.id)
        ? this.code
        : null;
    const inbound = (c.state.invitations || []).map((p) =>
      row(
        p.world,
        `${p.username} · ${expires(p.expires)}`,
        button(this.game.active ? "Save & Join" : "Join", "join", p.id) +
          button("Decline", "dismiss", p.id),
      ),
    );
    const outbound = (c.state.outgoing || []).map((p) =>
      row(p.world, `Sent to ${p.username} · ${expires(p.expires)}`),
    );
    const access = (c.state.access || []).map((p) =>
      row(
        p.world,
        p.incoming
          ? `${p.username} requested access`
          : `${p.username} · ${p.approved ? "Approved" : "Pending"}`,
        p.incoming && !p.approved
          ? button("Approve", "approve-access", p.key) +
              button("Decline", "decline-access", p.key)
          : !p.incoming && p.approved
            ? button("Join World", "join-approved", p.key)
            : "",
      ),
    );
    return `<section class="online-card"><h3>World Invitations</h3>${list([...inbound, ...outbound], "No pending invitations.")}</section>
      ${access.length ? `<section class="online-card"><h3>World Access Requests</h3>${access.join("")}</section>` : ""}
      ${
        m.connected && m.online && !m.isGuest && m.online.privacy !== "private"
          ? `<section class="online-card"><h3>Invite Codes</h3>
        <form data-social-form="new-code" class="online-grid">
          <label>Uses<input name="uses" type="number" min="1" max="32" value="1" required></label>
          <label>Expires in minutes<input name="minutes" type="number" min="1" max="60" value="15" required></label>
          <button>Create Code</button>
        </form>
        ${liveCode ? `<label>New Invite Code<input value="${esc(liveCode.code)}" readonly></label>${button("Copy Code", "copy-code")}` : ""}
        ${(c.state.codes || [])
          .filter((code) => code.room === m.room)
          .map((code) =>
            row(
              `${code.remaining} uses remaining`,
              expires(code.until),
              button("Revoke", "revoke-code", code.id),
            ),
          )
          .join("")}
      </section>`
          : ""
      }`;
  }
  settings() {
    const c = this.client,
      online = c.status === "online",
      p = c.state.preferences || DEFAULT_SOCIAL_PREFERENCES;
    const m = this.game.multiplayer;
    return `${
      online && m.connected && !m.isGuest && m.online?.worldId
        ? `
      <section class="online-card"><h3>World Access</h3>
        <form data-social-form="world-access" class="online-grid">
          <label>Username or Player ID<input name="player" maxlength="36" required></label>
          ${field("Access", "status", "allowed", ["allowed", "banned", "clear"], ["Whitelist", "Ban", "Clear"])}
          <button>Update Access</button>
        </form>
        ${button("View Access List", "access-list")}
        ${
          this.worldAccess?.room === m.room
            ? list(
                this.worldAccess.entries.map((entry) =>
                  row(
                    entry.username,
                    entry.status === "banned" ? "Banned" : "Whitelisted",
                  ),
                ),
                "Access list is empty.",
              )
            : ""
        }
      </section>`
        : ""
    }
    ${
      online
        ? `<section class="online-card"><h3>Privacy and Presence</h3><form data-social-form="preferences" class="online-grid">
      ${field("Visibility", "visibility", p.visibility, ["visible", "hidden"], ["Visible to friends", "Appear offline"])}
      ${field("Availability", "availability", p.availability, ["available", "away", "dnd"], ["Available", "Away", "Do Not Disturb"])}
      ${field("Friend Requests", "requests", p.requests, ["everyone", "nobody"], ["Everyone", "Nobody"])}
      ${field("World Invitations", "invitations", p.invitations, ["friends", "nobody"], ["Friends", "Nobody"])}
      ${privacy("Default World Access", p.worldPrivacy)}
      ${field("World Chat", "chat", p.chat, ["all", "hidden"], ["Show player chat", "Hide player chat"])}
      <button>Save Preferences</button>
    </form></section>
    <section class="online-card"><h3>Blocked Players</h3>${list(
      (c.state.blocked || []).map((p) =>
        row(p.username, "Blocked", button("Unblock", "unblock", p.id)),
      ),
      "No blocked players.",
    )}</section>`
        : ""
    }
    <section class="online-card"><h3>Account and Connection</h3>
      ${online ? `<p>Player ID <code>${esc(c.state.profile?.id)}</code></p>${button("Back Up Account", "backup")}${button("Sign Out", "signout")}` : ""}
      <label class="account-restore">Restore Account<input type="file" data-restore-account accept="application/json,.json"></label>
      ${c.url ? button("Test Connection", "diagnostics") : ""}
      <details ${c.url ? "" : "open"}><summary>Custom Account Service</summary>
        <form data-social-form="service"><label>Service Address<input type="url" name="service" value="${esc(c.url)}" required></label><button>Use Service</button></form>
      </details></section>`;
  }
  render() {
    const c = this.client,
      g = this.game,
      ui = g.ui,
      tab = this.tab || "play";
    const prior = ui.overlay.querySelector(".online-multiplayer");
    const focusedTab = document.activeElement?.dataset.socialTab;
    const scroll = prior?.dataset.tab === tab ? prior.scrollTop : 0;
    const inviteCount =
      (c.state.invitations?.length || 0) +
      (c.state.access?.filter(
        (r) => (r.incoming && !r.approved) || (!r.incoming && r.approved),
      ).length || 0);
    const requestCount =
      c.state.requests?.filter((r) => r.incoming).length || 0;
    const content =
      tab === "direct" ? ui.multiplayerDirectContent(this.invite) : this[tab]();
    ui.setScreen(
      "multiplayer",
      `<main class="dialog multiplayer-dialog online-multiplayer" data-tab="${tab}">
      <header class="multiplayer-header"><h2>Multiplayer</h2><div class="multiplayer-account" aria-label="Online account">${this.account()}</div></header>
      <nav class="multiplayer-nav" aria-label="Multiplayer sections">
      ${Object.entries(tabs)
        .map(([id, label]) => {
          const count =
            id === "invitations"
              ? inviteCount
              : id === "friends"
                ? requestCount
                : 0;
          return `<button type="button" data-social-tab="${id}"${tab === id ? ' aria-current="page"' : ""}>${label}${count ? ` (${count})` : ""}</button>`;
        })
        .join("")}</nav>
      <div id="online-progress" class="online-notice" role="status">${esc(this.notice)}</div>
      ${c.error && tab !== "direct" ? `<p class="online-error" role="alert">${esc(c.error)}</p>` : ""}
      ${content}
      <button class="primary wide" data-action="back">Done</button>
      </main>`,
    );
    const panel = ui.overlay.querySelector("main");
    panel.scrollTop = scroll;
    if (focusedTab && prior)
      panel
        .querySelector(`[data-social-tab="${focusedTab}"]`)
        ?.focus({ preventScroll: true });
    if (g.multiplayer.connected) ui.updateSession();
    const run = async (fn, control) => {
      if (this.busy) return;
      this.busy = true;
      if (control) control.disabled = true;
      this.notice = "";
      try {
        c.error = "";
        await fn();
      } catch (error) {
        c.error = error.message;
        g.ui.toast(error.message);
      } finally {
        this.busy = false;
        if (ui.screen === "multiplayer") this.render();
      }
    };
    panel.addEventListener("click", (event) => {
      const tabButton = event.target.closest("[data-social-tab]");
      if (tabButton && !this.busy) {
        this.tab = tabButton.dataset.socialTab;
        this.notice = "";
        this.render();
        ui.overlay.querySelector(`[data-social-tab="${this.tab}"]`)?.focus();
        this.loadWorlds();
        return;
      }
      const b = event.target.closest("[data-social]");
      if (!b) return;
      run(async () => {
        const { social: action, id } = b.dataset;
        if (action === "invite") await c.invite(id);
        else if (
          action === "join" ||
          action === "join-approved" ||
          action === "join-world"
        )
          await c.join(action, action === "join-world" ? { room: id } : { id });
        else if (action === "backup") await c.backup();
        else if (action === "signout") await c.signOut();
        else if (action === "diagnostics") {
          const result = await c.diagnostics();
          this.notice = `Game relay reachable · ${result.latency} ms · ${result.secure ? "Encrypted" : "Local"}`;
        } else if (action === "access-list") {
          const room = g.multiplayer.room;
          this.worldAccess = {
            room,
            entries: await c.action("get-world-access", { room }),
          };
        } else if (action === "copy-code") {
          if (!this.code) return;
          await navigator.clipboard.writeText(this.code.code);
          this.notice = "Invite code copied.";
        } else if (action === "revoke-code") {
          await c.action(action, { id, room: g.multiplayer.room });
          this.code = null;
        } else if (action === "send-request") {
          await c.action("request", { username: id });
          this.search = null;
          this.notice = "Friend request sent.";
        } else if (action === "request-access") {
          await c.action(action, { room: id });
          this.notice = "Access requested.";
        } else {
          await c.action(action, { id });
          if (this.search?.id === id) this.search = null;
        }
      }, b);
    });
    panel.addEventListener("submit", (event) => {
      const form = event.target,
        action = form.dataset.socialForm;
      if (!action) return;
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      run(async () => {
        if (action === "service") await c.configure(data.service);
        else if (action === "signin") {
          await c.connect(data.username || undefined);
          if (this.tab === "direct") this.tab = "play";
          this.loadWorlds();
        } else if (action === "add")
          this.search = await c.action("search", { username: data.username });
        else if (action === "preferences")
          await c.action(action, { values: data });
        else if (action === "world-access") {
          const room = g.multiplayer.room;
          this.worldAccess = {
            room,
            entries: await c.action("set-world-access", { room, ...data }),
          };
        } else if (action === "code")
          await c.join("join-code", { code: data.code });
        else if (action === "new-code") {
          this.code = await c.action("create-code", {
            room: g.multiplayer.room,
            uses: Number(data.uses),
            minutes: Number(data.minutes),
          });
        } else if (action === "host") {
          if (!g.active && data.world) {
            await g.loadWorld(data.world);
            if (!g.active || g.id !== data.world) return;
            g.pause();
            this.open({ tab: "play" });
          }
          await c.host({
            privacy: data.worldPrivacy,
            capacity: Number(data.capacity),
            whitelist: data.whitelist === "on",
          });
          this.notice = "World open.";
        }
      }, form.querySelector("button:not([type=button])"));
    });
    panel
      .querySelector("[data-restore-account]")
      ?.addEventListener("change", (event) => {
        const file = event.target.files[0];
        if (file) run(() => c.restore(file));
      });
    panel.addEventListener("focusout", () => {
      if (!this.dirty) return;
      setTimeout(() => {
        if (
          ui.screen !== "multiplayer" ||
          !panel.isConnected ||
          panel.contains(document.activeElement)
        )
          return;
        this.dirty = false;
        this.update();
      }, 0);
    });
  }
}
