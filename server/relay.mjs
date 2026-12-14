import { serveGame } from "./web-files.mjs";
import {routeArena} from "./arena.mjs";
import {createWatchRouter} from "./watch.mjs";
import { createServer } from "node:http";
import { createServer as createSecureServer } from "node:https";
import { readFile } from "node:fs/promises";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { networkInterfaces } from "node:os";
import { WebSocketServer, WebSocket } from "ws";

import { PROTOCOL } from "./protocol.mjs";
import { worldOptions } from "./social-protocol.mjs";
export { PROTOCOL };
export const MAX_PLAYERS = 8;
export function normalizePublicURL(value) {
  if (!value) return "";
  const u = new URL(value);
  if (
    !["http:", "https:"].includes(u.protocol) ||
    u.username ||
    u.password ||
    u.pathname !== "/" ||
    u.search ||
    u.hash
  )
    throw Error(
      "PUBLIC_URL must be an HTTP(S) origin, such as https://play.example.com",
    );
  return u.origin;
}
const token = (n) => randomBytes(n).toString("base64url");
const digest = (key) => createHash("sha256").update(key).digest("base64url");
const text = (s, n) =>
  typeof s === "string"
    ? s
        .replace(/[\u0000-\u001f\u007f]/g, "")
        .trim()
        .slice(0, n)
    : "";
const sameKey = (a, b) =>
  typeof a === "string" && /^[a-z0-9_-]+$/i.test(a) &&
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// The host browser owns simulation and saving. This relay owns room membership,
// routing and limits; it never accepts guest world snapshots or stores passwords.
export function createRelay({
  htmlPath = resolve("dist/DCSMCRAFT-Standalone.html"),
  webRoot,
  maxConnections = 64,
  publicURL = "",
  tls,
  social=null,
} = {}) {
  publicURL = normalizePublicURL(publicURL);
  if (tls && (!tls.cert || !tls.key))
    throw Error("HTTPS needs both a TLS certificate and private key.");
  const rooms = new Map();
  let shuttingDown = false;
  const handler = async (req, res) => {
    if (req.url === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true, protocol: PROTOCOL, ...(social?{social:true}:{}) }));
      return;
    }
    await serveGame(req, res, { htmlPath, webRoot });
  };
  const http = tls ? createSecureServer(tls, handler) : createServer(handler);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 8 * 1024 * 1024,
    perMessageDeflate: false,
  });
  http.on("upgrade", (req, socket, head) => {
    if (req.url === "/social" && social) {
      social.upgrade(req, socket, head);
      return;
    }
    if (req.url !== "/relay" || wss.clients.size >= maxConnections) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) =>
      wss.emit("connection", ws, req),
    );
  });
  const send = (ws, data) => {
    if (ws?.readyState !== WebSocket.OPEN) return;
    // A slow client must not grow the relay's memory without bound.
    if (ws.bufferedAmount > 12 * 1024 * 1024) {
      ws.close(1013, "Connection too slow");
      return;
    }
    ws.send(JSON.stringify(data));
  };
  const roster = (room) =>
    [room.host, ...room.guests.values()].map((ws) => ({
      id: ws.id,
      name: ws.name,
      host: ws === room.host,
      accountId:ws.account?.id,
    }));
  function broadcast(room, data) {
    for (const ws of [room.host, ...room.guests.values()]) send(ws, data);
  }
  function closeRoom(room) {
    clearTimeout(room.hostDeadline);
    rooms.delete(room.id);
    room.host.room = null;
    social?.unbindRoom(room);
    for (const guest of room.guests.values()) {
      guest.room = null;
      send(guest, { type: "ended", reason: "The host closed the session or could not reconnect." });
      guest.close(1000, "Host left");
    }
  }
  function waitForHost(room) {
    clearTimeout(room.hostDeadline);
    room.watch = null;
    room.waitingForHost = true;
    for (const guest of room.guests.values()) send(guest, { type: "host-reconnecting" });
    room.hostDeadline = setTimeout(() => closeRoom(room), 45000);
    room.hostDeadline.unref();
    social?.publish();
  }
  function leave(ws, graceful = true) {
    const room = ws.room;
    ws.room = null;
    if (!room) return;
    room.watch?.leave(ws.id);
    if (room.host === ws) {
      if (room.online && !graceful && !shuttingDown) waitForHost(room);
      else closeRoom(room);
    } else {
      room.guests.delete(ws.id);
      social?.online.left(room, ws, graceful);
      social?.publish();
      send(room.host, { type: "peer-left", id: ws.id });
      broadcast(room, { type: "roster", players: roster(room) });
    }
  }
  function describeGuest(ws) {
    return { type: "peer-join", id: ws.id, name: ws.name, accountId: ws.account?.id, resume: ws.resume };
  }
  wss.on("connection", (ws) => {
    ws.id = token(9);
    ws.alive = true;
    ws.window = Date.now();
    ws.messages = 0;
    ws.bytes = 0;
    const deadline = setTimeout(() => {
      if (!ws.room) ws.close(1008, "Join timeout");
    }, 10000);
    deadline.unref();
    ws.on("pong", () => (ws.alive = true));
    ws.on("message", (raw, isBinary) => {
      try {
        if (isBinary) throw Error("Text messages required");
        if (Date.now() - ws.window > 1000) {
          ws.window = Date.now();
          ws.messages = 0;
          ws.bytes = 0;
        }
        if(++ws.messages>140)throw Error("Message rate exceeded");
        const hostSender = ws.room?.host === ws;
        if (!hostSender && raw.length > 164000) throw Error("Message too large");
        const m = JSON.parse(raw.toString());
        if (
          !m ||
          typeof m !== "object" ||
          Array.isArray(m) ||
          typeof m.type !== "string"
        )
          throw Error("Invalid message");
        if (ws.room && m.type === "watch-frame" && raw.length <= 164000) {
          if ((ws.mediaWindow || 0) < Date.now() - 1000) {
            ws.mediaWindow = Date.now();
            ws.mediaBytes = 0;
          }
          if ((ws.mediaBytes += raw.length) > 900 * 1024) return;
        } else if ((ws.bytes += raw.length) > (hostSender ? 16 * 1024 * 1024 : 96 * 1024)) {
          throw Error("Message rate exceeded");
        }
        if (m.type === "ping") {
          send(ws, { type: "pong", at: Number(m.at) || 0, protocol: PROTOCOL });
          return;
        }
        if (!ws.room) {
          if (m.protocol !== PROTOCOL)
            throw Error("Game versions do not match");
          if (m.hubToken) {
            ws.account = social?.identity(m.hubToken);
            if (!ws.account) throw Error("Sign in to Multiplayer again.");
          }
          ws.name = ws.account?.username||text(m.name,20)||'Player';
          if (m.type === "resume-host") {
            const room = rooms.get(m.room);
            if (!room?.online || !ws.account || ws.account.id !== room.host.account.id ||
                typeof m.hostRecovery !== "string" || m.hostRecovery.length !== 32 ||
                !sameKey(digest(m.hostRecovery), room.hostRecovery))
              throw Error("The hosted world is no longer available.");
            if (!room.waitingForHost) waitForHost(room);
            clearTimeout(room.hostDeadline);
            const previous = room.host;
            ws.id = previous.id;
            previous.room = null;
            previous.terminate();
            room.host = ws;
            room.waitingForHost = false;
            ws.room = room;
            send(ws, {
              type: "created", room: room.id, id: ws.id, players: roster(room),
              capacity: room.capacity, publicURL,
            });
            for (const guest of room.guests.values()) send(ws, describeGuest(guest));
            broadcast(room, { type: "roster", players: roster(room) });
          } else if (m.type === "create") {
            const online = worldOptions(m.online, m.friendsOnly);
            if (online && !ws.account) throw Error("Sign in before hosting online.");
            if (online && [...rooms.values()].some((room) => room.online && room.host.account.id === ws.account.id))
              throw Error("This account already hosts an online world.");
            const hostRecovery = online ? token(24) : undefined;
            const room = {
              id: token(6),
              key: token(24),
              host: ws,
              guests: new Map(),
              online,
              hostRecovery: hostRecovery ? digest(hostRecovery) : undefined,
              capacity: online?.capacity ?? MAX_PLAYERS,
              admissions: new Map(),
            };
            rooms.set(room.id, room);
            ws.room = room;
            social?.bindRoom(room);
            send(ws, {
              type: "created",
              room: room.id,
              key: online ? undefined : room.key,
              hostRecovery,
              capacity: room.capacity,
              id: ws.id,
              players: roster(room),
              publicURL,
            });
          } else if (m.type === "join") {
            const room = rooms.get(m.room);
            if (!room) throw Error("Invitation is invalid or the host is offline");
            if (room.waitingForHost) throw Error("The host is reconnecting.");
            const resumed = room.online && ws.account && social.online.resume(m.reconnect, ws.account.id, room);
            if (room.guests.size >= room.capacity - 1 && !room.guests.has(resumed?.ws.id))
              throw Error(`This world is full (${room.capacity} players)`);
            if (room.online && (!ws.account || (ws.account.id === room.host.account.id)))
              throw Error("Invitation is invalid or the host is offline");
            if (!resumed && ws.account && [...room.guests.values()].some((p) => p.account?.id === ws.account.id))
              throw Error("Invitation is invalid or this account already joined");
            const admission = room.online && (resumed || social.online.consume(m.key, ws.account.id, room));
            if (room.online ? !admission : !sameKey(m.key, room.key))
              throw Error("Invitation is invalid or the host is offline");
            if (resumed?.ws.room === room) {
              leave(resumed.ws, false);
              resumed.ws.terminate();
            }
            ws.room = room;
            ws.resume = typeof m.resume === "string" ? m.resume.slice(0, 64) : "";
            room.guests.set(ws.id, ws);
            const reconnect = admission && social.online.admit(ws.account.id, room, admission.method, ws);
            send(ws, {
              type: "joined",
              id: ws.id,
              room: room.id,
              capacity: room.capacity,
              reconnect: reconnect || undefined,
              players: roster(room),
            });
            send(room.host, describeGuest(ws));
            broadcast(room, { type: "roster", players: roster(room) });
          } else throw Error("Create or join a room first");
          social?.publish();
          clearTimeout(deadline);
          return;
        }
        const room = ws.room,
          host = room.host === ws;
        if (room.waitingForHost) return;
        room.watch ||= createWatchRouter(room,send);
        if(room.watch.route(ws,m))return;
        if(routeArena(room,ws,m,send))return;
        if(m.type==='realm-ready'){if(host)throw Error('Guest acknowledgement required.');send(room.host,{type:'realm-ready',id:ws.id,epoch:m.epoch});return;}
        const chatAllowed = (person) =>
          !ws.account || !person.account || !social?.store.blocked(ws.account.id, person.account.id);
        const playerChat = (person, data) => {
          if (chatAllowed(person)) send(person, { ...data, sender: ws.id });
        };
        if (m.type === "private-chat" || m.type === "emote") {
          if (Date.now() - (ws.chatAt || 0) < 500) return;
          ws.chatAt = Date.now();
          const message = text(m.message, 160);
          if (!message) return;
          if (m.type === "emote") {
            for (const person of [room.host, ...room.guests.values()])
              playerChat(person, { type: "chat", name: "*", message: ws.name + " " + message });
          } else {
            const recipient = m.to === room.host.id ? room.host : room.guests.get(m.to);
            if (!recipient || !chatAllowed(recipient)) {
              send(ws, { type: "chat", name: "World", message: "That player cannot receive messages." });
              return;
            }
            const data = { type: "chat", name: "Whisper", message: ws.name + " → " + recipient.name + ": " + message };
            send(ws, { ...data, sender: ws.id, replyTo: recipient.id });
            if (recipient !== ws) playerChat(recipient, { ...data, replyTo: ws.id });
          }
          return;
        }
        if (m.type === "chat") {
          const message = text(m.message, 160);
          if (message.startsWith("/")) {
            send(ws, {
              type: "chat",
              name: "World",
              message:
                "Commands can only be run by the world owner in the game chat.",
            });
            return;
          }
          if (Date.now() - (ws.chatAt || 0) < 500) {
            send(ws, {
              type: "chat",
              name: "World",
              message: "Please wait a moment between chat messages.",
            });
            return;
          }
          ws.chatAt = Date.now();
          if (message)
            for (const person of [room.host, ...room.guests.values()])
              playerChat(person, { type: "chat", id: ws.id, name: ws.name, message });
          return;
        }
        if (host) {
          if (m.type === "announcement") {
            const message = text(m.message, 160);
            if (message)
              broadcast(room, { type: "chat", name: "World", message });
          } else if(m.type==="combat-event"){
            const e=m.event;if(!e||!Number.isSafeInteger(e.id)||![e.x,e.y,e.z].every(Number.isFinite))throw Error('Invalid combat event');
            for(const guest of room.guests.values())send(guest,{type:'combat-event',event:e});
          } else if (m.type === "private-state")
            send(room.guests.get(m.to), {
              type: "private-state",
              state: m.state,
            });
          else if (m.type === "welcome" && typeof m.to === "string")
            send(room.guests.get(m.to), { type: "welcome", world: m.world });
          else if (m.type === "state") {
            for (const guest of room.guests.values())
              if(!m.to||m.to===guest.id)send(guest, { type: "state", state: m.state });
          } else if (m.type === "poses") {
            for (const guest of room.guests.values())
              send(guest, { type: "poses", players: m.players });
          } else if (m.type === "ack")
            send(room.guests.get(m.to), {
              type: "ack",
              seq: m.seq,
              ok: !!m.ok,
              message: text(m.message, 160),
              cooldowns: m.cooldowns,
            });
          else if (m.type === "kick") {
            const guest = room.guests.get(m.id);
            if (guest) {
              send(guest, {
                type: "ended",
                reason: "The host removed you from the session.",
              });
              guest.close(1000, "Removed by host");
            }
          } else throw Error("Unsupported host message");
        } else if (m.type === "input") {
          if (
            !m.input ||
            typeof m.input !== "object" ||
            JSON.stringify(m.input).length > 2048
          )
            throw Error("Invalid input");
          send(room.host, { type: "input", id: ws.id, input: m.input });
        } else if (m.type === "pose") {
          if (
            !m.pose ||
            typeof m.pose !== "object" ||
            JSON.stringify(m.pose).length > 2048
          )
            throw Error("Invalid pose");
          send(room.host, { type: "pose", id: ws.id,realmEpoch:m.realmEpoch, pose: m.pose });
        } else if (m.type === "command") {
          if (
            !Number.isSafeInteger(m.seq) ||
            m.seq < 0 ||
            ![
              "break",
              "use",
              "attack",
              "verity",
              "pulse",
              "release-use",
              "swap-hands",
              "offhand-use",
              "seeker",
              "pistol",
              "inventory",
              "menu",
              "close",
              "drop",
              "respawn",
              "stand", "trade", "enchant", "style",
            ].includes(m.kind) ||
            (m.payload != null &&
              (typeof m.payload !== "object" ||
                Array.isArray(m.payload) ||
                JSON.stringify(m.payload).length > 2048)) ||
            (m.held != null &&
              (typeof m.held !== "string" || m.held.length > 40))
          )
            throw Error("Invalid command");
          if (m.seq <= (ws.lastCommand ?? -1)) return;
          ws.lastCommand = m.seq;
          send(room.host, {
            type: "command",
            realmEpoch:m.realmEpoch,
            id: ws.id,
            seq: m.seq,
            kind: m.kind,
            held: m.held,
            selected: m.selected,
            payload: m.payload,
          });
        } else throw Error("Guests cannot change shared state directly");
      } catch (e) {
        send(ws, { type: "error", message: e.message });
        ws.close(1008, "Invalid request");
      }
    });
    ws.on("close", (code) => {
      clearTimeout(deadline);
      leave(ws, code === 1000 || code === 1005);
    });
    ws.on("error", () => {});
  });
  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) {
        ws.terminate();
        continue;
      }
      ws.alive = false;
      ws.ping();
    }
  }, 30000);
  heartbeat.unref();
  http.on("close", () => clearInterval(heartbeat));
  return {
    http,
    wss,
    rooms,
    setPublicURL(value) {
      publicURL = normalizePublicURL(value);
      for (const room of rooms.values())
        send(room.host, { type: "public-address", publicURL });
    },
    listen: (port = 8787, host = "0.0.0.0") =>
      new Promise((resolve, reject) => {
        const fail = (error) => reject(error);
        http.once("error", fail);
        http.listen(port, host, () => {
          http.off("error", fail);
          resolve(http.address());
        });
      }),
    close: async () => {
      shuttingDown = true;
      clearInterval(heartbeat);
      for (const room of rooms.values()) closeRoom(room);
      for (const ws of wss.clients) ws.terminate();
      await new Promise((resolve) => wss.close(resolve));
      await social?.close();
      if (http.listening) await new Promise((resolve) => http.close(resolve));
    },
  };
}
if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const certPath = process.env.TLS_CERT_FILE,
    keyPath = process.env.TLS_KEY_FILE;
  if (!!certPath !== !!keyPath)
    throw Error("Set both TLS_CERT_FILE and TLS_KEY_FILE for HTTPS.");
  const tls = certPath
    ? { cert: await readFile(certPath), key: await readFile(keyPath) }
    : undefined;
  const relay = createRelay({
    htmlPath: resolve(
      process.env.DCSMCRAFT_HTML || "dist/DCSMCRAFT-Standalone.html",
    ),
    publicURL: process.env.PUBLIC_URL || "",
    tls,
  });
  const address = await relay.listen(
    Number(process.env.PORT) || 8787,
    process.env.HOST || "0.0.0.0",
  );
  console.log(
    `DCSMCRAFT Survival & Creative relay · ${tls ? "https" : "http"}://localhost:${address.port}`,
  );
  for (const group of Object.values(networkInterfaces()))
    for (const n of group || [])
      if (n.family === "IPv4" && !n.internal)
        console.log(
          `LAN: ${tls ? "https" : "http"}://${n.address}:${address.port} (${tls ? "certificate must cover this address" : "use this address in LAN invitations"})`,
        );
  console.log(
    "Keep this process and the host game open. For internet invitations, use a public HTTPS/WSS reverse proxy or a port-forwarded server; never expose your development server.",
  );
  if (process.env.PUBLIC_URL)
    console.log(`Internet invitations: ${process.env.PUBLIC_URL}`);
  const stop = async () => {
    await relay.close();
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}
