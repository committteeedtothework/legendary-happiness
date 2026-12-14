import {
  usernameOf,
  serviceURL,
  challengeMessage,
} from "../server/social-protocol.mjs";
import {
  identityGet,
  identityPut,
  newIdentity,
  exportIdentity,
  importIdentity,
} from "./social-identity.js";
import { invitationURL } from "./multiplayer.js";
import { MultiplayerPanel } from "./friends-panel.js";
import { probeRelay } from "./relay-connection.js";
const encoded = (data) =>
  btoa(String.fromCharCode(...new Uint8Array(data)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
export class FriendsClient {
  constructor(game) {
    this.game = game;
    this.pending = new Map();
    this.sequence = 0;
    this.state = { friends: [], requests: [], invitations: [], blocked: [] };
    this.status = "offline";
    this.panel = new MultiplayerPanel(this);
    this.retryDelay = 1000;
    this.ready = this.boot().catch((e) => {
      this.error = e.message;
    }).finally(() => this.changed());
  }
  async boot() {
    const configured =
      globalThis.DCSMCRAFT_SOCIAL_URL ||
      (typeof __DCSMCRAFT_SOCIAL_URL__ !== "undefined"
        ? __DCSMCRAFT_SOCIAL_URL__
        : "");
    try {
      this.url = serviceURL(
        localStorage.getItem("dcsmcraft-friends-service") || configured,
      );
    } catch {
      this.url = "";
    }
    if (!this.url && ["http:", "https:"].includes(location.protocol)) {
      try {
        const r = await fetch(new URL("/health", location.origin), {
          signal: AbortSignal.timeout(3000),
        });
        const info = await r.json();
        if (info.social === true) this.url = serviceURL(location.origin);
      } catch {}
    }
    if (this.url) {
      this.identity = await identityGet(this.url);
      this.autoSignIn = this.identity?.registered &&
        localStorage.getItem("dcsmcraft-signed-out:" + this.url) !== "true";
      if (this.autoSignIn) this.connect().catch(() => {});
    }
  }
  changed() {
    this.updateBadge();
    this.panel.update();
  }
  updateBadge() {
    const n =
      (this.state.invitations?.length || 0) +
      (this.state.requests?.filter((r) => r.incoming).length || 0);
    for (const b of document.querySelectorAll("[data-action=multiplayer]")) {
      const label = b.dataset.label || "Multiplayer";
      b.textContent = n ? `${label} (${n})` : label;
    }
  }
  async configure(raw) {
    const url = serviceURL(raw);
    if (this.game.multiplayer.connected || this.game.multiplayer.recovering)
      throw Error("Leave the current server before changing services.");
    this.disconnect();
    this.autoSignIn = false;
    this.url = url;
    this.identity = await identityGet(url);
    this.state = { friends: [], requests: [], invitations: [], blocked: [] };
    localStorage.setItem("dcsmcraft-friends-service", url);
    this.changed();
  }
  async connect(username) {
    if (!this.url) throw Error("The online service is unavailable. Try again later or check Multiplayer Settings.");
    if (this.socket?.readyState === WebSocket.OPEN && this.token) return;
    if (!this.connecting) {
      this.connecting = this.openSocket(username).catch((e) => {
        this.status = "offline";
        this.error = e.message;
        this.changed();
        this.retry();
        throw e;
      }).finally(() => { this.connecting = null; });
    }
    return this.connecting;
  }
  async openSocket(username) {
    this.disconnect();
    const generation = this.generation;
    this.error = "";
    this.status = "connecting";
    this.changed();
    if (username) {
      const name = usernameOf(username);
      if (this.identity?.registered && name !== this.identity.username)
        throw Error("Restore the account backup to use another username.");
      if (!this.identity) this.identity = await newIdentity(name);
      else if (!this.identity.registered) this.identity.username = name;
      await identityPut(this.url, this.identity);
    } else this.identity ||= await identityGet(this.url);
    if (!this.identity) {
      this.status = "offline";
      throw Error("Choose a username first.");
    }
    if (generation !== this.generation) throw Error("Sign-in cancelled.");
    const target = new URL(this.url);
    target.protocol = target.protocol === "https:" ? "wss:" : "ws:";
    target.pathname = "/social";
    const ws = (this.socket = new WebSocket(target));
    return new Promise((resolve, reject) => {
      let finished = false;
      const fail = (e) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        this.error = e.message || String(e);
        this.status = "offline";
        this.changed();
        reject(e);
      };
      const timer = setTimeout(() => {
        fail(Error("Friends service did not respond."));
        ws.close();
      }, 12000);
      ws.onmessage = async (event) => {
        if (this.socket !== ws) return;
        try {
          const m = JSON.parse(event.data);
          if (m.type === "challenge") {
            if (
              m.audience !== this.url ||
              typeof m.nonce !== "string" ||
              m.nonce.length > 100
            )
              throw Error("Friends service identity does not match.");
            const data = new TextEncoder().encode(
              challengeMessage(
                m.nonce,
                this.identity.username,
                this.identity.publicKey,
                this.url,
              ),
            );
            const signature = encoded(
              await crypto.subtle.sign(
                { name: "ECDSA", hash: "SHA-256" },
                this.identity.privateKey,
                data,
              ),
            );
            if (this.socket !== ws) return;
            const result = await this.request(
              this.identity.registered ? "login" : "register",
              {
                username: this.identity.username,
                publicKey: this.identity.publicKey,
                signature,
              },
            );
            if (this.socket !== ws) return;
            this.identity.registered = true;
            await identityPut(this.url, this.identity);
            if (this.socket !== ws) return;
            this.token = result.token;
            this.state = result;
            this.status = "online";
            this.autoSignIn = true;
            this.retryDelay = 1000;
            this.activity = null;
            localStorage.removeItem("dcsmcraft-signed-out:" + this.url);
            this.keepSession = setInterval(() => {
              this.request("renew").catch(() => ws.close());
            }, 60 * 60000);
            this.updatePresence();
            finished = true;
            clearTimeout(timer);
            this.changed();
            resolve();
          } else if (m.type === "response") {
            const p = this.pending.get(m.request);
            if (p) {
              clearTimeout(p.timer);
              this.pending.delete(m.request);
              m.ok
                ? p.resolve(m.result)
                : p.reject(Error(m.message || "Request failed."));
            }
          } else if (m.type === "state") {
            const previous = new Set(
              this.state.invitations?.map((i) => i.id) || [],
            );
            const priorRequests = new Set(this.state.requests?.map((i) => i.id) || []);
            this.state = m.state;
            if (this.status === "online" && this.state.preferences?.availability !== "dnd" &&
                this.game.ui.screen !== "multiplayer") {
              const fresh = this.state.invitations?.find(
                (i) => !previous.has(i.id),
              );
              if (fresh)
                this.game.ui.toast(
                  `${fresh.username} invited you. Open Multiplayer to join.`,
                );
              else {
                const request = this.state.requests?.find((r) => r.incoming && !priorRequests.has(r.id));
                if (request) this.game.ui.toast(`Friend request from ${request.username}.`);
              }
            }
            this.changed();
          }
        } catch (e) {
          fail(e);
          ws.close();
        }
      };
      ws.onerror = () => fail(Error("Friends service is unavailable."));
      ws.onclose = () => {
        if (this.socket !== ws) {
          fail(Error("Sign-in cancelled."));
          return;
        }
        clearInterval(this.keepSession);
        for (const p of this.pending.values()) {
          clearTimeout(p.timer);
          p.reject(Error("Friends service disconnected."));
        }
        this.pending.clear();
        this.token = null;
        this.status = "offline";
        this.changed();
        fail(Error("Multiplayer service disconnected."));
        this.retry();
      };
    });
  }
  request(action, data = {}) {
    if (this.socket?.readyState !== WebSocket.OPEN)
      return Promise.reject(Error("Sign in to Multiplayer first."));
    return new Promise((resolve, reject) => {
      const request = ++this.sequence,
        timer = setTimeout(() => {
          this.pending.delete(request);
          reject(Error("The service did not respond."));
        }, 10000);
      this.pending.set(request, { resolve, reject, timer });
      try {
        this.socket.send(JSON.stringify({ ...data, request, action }));
      } catch (error) {
        clearTimeout(timer);
        this.pending.delete(request);
        reject(error);
      }
    });
  }
  async action(action, data) {
    await this.connect();
    const result = await this.request(action, data);
    if (result?.profile) this.state = result;
    this.changed();
    return result;
  }
  retry() {
    if (!this.autoSignIn || this.retryTimer || !this.identity?.registered) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.autoSignIn) this.connect().catch(() => {});
    }, this.retryDelay + Math.random() * 500);
    this.retryDelay = Math.min(this.retryDelay * 2, 30000);
  }
  updatePresence() {
    if (!this.token) return;
    const { active, multiplayer } = this.game;
    const activity = multiplayer.connected ? "multiplayer" : active ? "singleplayer" : "menu";
    if (activity === this.activity) return;
    this.activity = activity;
    this.request("presence", { activity }).catch(() => {
      if (this.activity === activity) this.activity = null;
    });
  }
  async signOut() {
    if (this.game.multiplayer.connected || this.game.multiplayer.recovering)
      throw Error("Leave the online world before signing out.");
    this.autoSignIn = false;
    localStorage.setItem("dcsmcraft-signed-out:" + this.url, "true");
    if (this.token) await this.request("logout").catch(() => {});
    this.disconnect();
    this.state = {};
    this.error = "";
    this.changed();
  }
  async host(values = {}) {
    await this.ready;
    await this.connect();
    const g = this.game, m = g.multiplayer;
    if (!g.active || m.isGuest) throw Error("Open one of your saved worlds first.");
    if (m.connected) throw Error("Close the current multiplayer session first.");
    await g.save();
    await m.connect({
      server: this.url,
      name: this.identity.username,
      hubToken: this.token,
      online: {
        name: g.name, worldId: g.id,
        privacy: values.privacy || this.state.preferences?.worldPrivacy || "friends",
        capacity: values.capacity || 8,
        whitelist: values.whitelist === true,
      },
      onProgress: (message) => this.panel.progress(message),
    });
    this.updatePresence();
  }
  async invite(id) {
    await this.ready;
    await this.connect();
    const g = this.game, m = g.multiplayer;
    if (!g.active || m.isGuest) throw Error("Open one of your saved worlds first.");
    if (!m.connected) await this.host();
    if (!m.online || new URL(m.server).host !== new URL(this.url).host)
      throw Error("Open your world through Play Online before inviting friends.");
    await this.action("invite", { id, room: m.room });
    g.ui.toast("Invitation sent.");
  }
  async join(action, data) {
    await this.ready;
    const g = this.game;
    const result = await this.action(action, data);
    this.panel.progress("Preparing to join…");
    if (g.multiplayer.connected && g.multiplayer.room === result.room)
      throw Error("You are already in this world.");
    if (g.active) {
      await g.quit();
      if (g.active) throw Error("Save your current world before joining.");
    }
    g.ui.loading("Connecting to world…");
    try {
      await g.multiplayer.connect({
        invite: invitationURL(this.url, result.room, result.ticket),
        name: this.identity.username,
        hubToken: this.token,
        onProgress: (message) => g.ui.loading(message),
      });
      g.pause();
    } catch (error) {
      if (!g.active) {
        g.multiplayer.isGuest = false;
        this.panel.open();
      }
      throw error;
    }
    this.updatePresence();
  }
  diagnostics() {
    return probeRelay(this.url, { access: "local" });
  }
  async backup() {
    const raw = await exportIdentity(this.url, this.identity),
      blob = new Blob([JSON.stringify(raw, null, 2)], {
        type: "application/json",
      }),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = `DCSMCRAFT-account-${this.identity.username}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  async restore(file) {
    if (file.size > 16384) throw Error("Account backup is too large.");
    if (this.game.multiplayer.connected || this.game.multiplayer.recovering)
      throw Error("Leave the server before restoring an account.");
    const saved = await importIdentity(JSON.parse(await file.text()));
    this.disconnect();
    this.url = saved.url;
    this.identity = saved.identity;
    localStorage.setItem("dcsmcraft-friends-service", this.url);
    await this.connect();
    this.changed();
  }
  disconnect() {
    const ws = this.socket;
    this.socket = null;
    this.token = null;
    this.status = "offline";
    this.generation = (this.generation || 0) + 1;
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    clearInterval(this.keepSession);
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(Error("Disconnected."));
    }
    this.pending.clear();
    ws?.close();
    this.changed();
  }
}
