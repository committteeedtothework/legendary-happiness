import { createHash, randomBytes } from "node:crypto";
import { WebSocket } from "ws";

const digest = (value) => createHash("sha256").update(value).digest("hex");
const secret = () => randomBytes(24).toString("base64url");

export class OnlineRooms {
  constructor(store, rooms) {
    this.store = store;
    this.rooms = rooms;
    this.tickets = new Map();
    this.codes = new Map();
    this.accessRequests = new Map();
  }
  find(id) {
    const room = this.rooms.get(id);
    return room?.online &&
      !room.waitingForHost &&
      room.host.readyState === WebSocket.OPEN
      ? room
      : null;
  }
  owned(id, roomId) {
    const room = this.find(roomId);
    if (room?.host.account.id !== id)
      throw Error("Open your world to multiplayer first.");
    return room;
  }
  canEnter(id, room, method) {
    const owner = room.host.account.id,
      { privacy } = room.online;
    if (id === owner || privacy === "private" || this.store.blocked(id, owner))
      return false;
    const access = this.store.worldAccess(owner, room.online.worldId, id);
    if (access === "banned" || (room.online.whitelist && access !== "allowed"))
      return false;
    if (method === "invite") return this.store.areFriends(id, owner);
    if (method === "code" || method === "approved") return true;
    if (privacy === "public") return true;
    if (privacy === "friends" || privacy === "extended") {
      if (this.store.areFriends(id, owner)) return true;
      return privacy === "extended" && this.store.haveMutualFriend(id, owner);
    }
    return false;
  }
  visible(room, id) {
    return (
      this.find(room.id) &&
      this.canEnter(id, room, "direct") &&
      this.store.preferences(room.host.account.id).visibility !== "hidden"
    );
  }
  summary(room) {
    return {
      id: room.id,
      name: room.online.name,
      owner: room.host.account.username,
      players: room.guests.size + 1,
      capacity: room.online.capacity,
    };
  }
  issue(id, room, method, credential) {
    if (!room || !this.canEnter(id, room, method))
      throw Error("That world is unavailable.");
    if (room.guests.size >= room.online.capacity - 1)
      throw Error("That world is full.");
    const ticket = secret();
    this.tickets.set(digest(ticket), {
      id,
      room: room.id,
      method,
      credential,
      until: Date.now() + 30000,
    });
    return { room: room.id, ticket };
  }
  consume(ticket, id, room) {
    if (
      typeof ticket !== "string" ||
      ticket.length !== 32 ||
      this.find(room.id) !== room
    )
      return false;
    const key = digest(ticket),
      grant = this.tickets.get(key),
      now = Date.now();
    if (
      grant?.room !== room.id ||
      grant.id !== id ||
      grant.until <= now ||
      !this.canEnter(id, room, grant.method)
    )
      return false;
    if (grant.method === "invite") {
      try {
        if (this.store.findInvite(id, grant.credential).room !== room.id)
          return false;
      } catch {
        return false;
      }
    }
    if (grant.method === "approved") {
      const request = this.accessRequests.get(grant.credential);
      if (
        !request?.approved ||
        request.until <= now ||
        !this.store.areFriends(id, request.owner)
      )
        return false;
    }
    if (grant.method === "code") {
      const code = this.codes.get(grant.credential);
      if (!code || code.until <= now || code.remaining < 1) return false;
      if (--code.remaining === 0) this.codes.delete(grant.credential);
    }
    this.tickets.delete(key);
    if (grant.method === "invite") this.store.dismiss(id, grant.credential);
    if (grant.method === "approved")
      this.accessRequests.delete(grant.credential);
    return { method: grant.method };
  }
  resume(key, id, room) {
    const saved = room.admissions?.get(id);
    return this.find(room.id) === room &&
      typeof key === "string" &&
      key.length === 32 &&
      saved?.until > Date.now() &&
      saved.hash === digest(key) &&
      this.canEnter(id, room, saved.method)
      ? saved
      : null;
  }
  admit(id, room, method, ws) {
    const key = secret();
    room.admissions.set(id, { method, hash: digest(key), until: Infinity, ws });
    this.store.visited(id, room);
    return key;
  }
  left(room, ws, graceful) {
    const saved = room.admissions?.get(ws.account?.id);
    if (saved?.ws !== ws) return;
    if (graceful) room.admissions.delete(ws.account.id);
    else saved.until = Date.now() + 90000;
  }
  createCode(owner, roomId, uses, minutes) {
    const room = this.owned(owner, roomId);
    if (room.online.privacy === "private")
      throw Error("This world is private.");
    if (
      !Number.isInteger(uses) ||
      uses < 1 ||
      uses > 32 ||
      !Number.isInteger(minutes) ||
      minutes < 1 ||
      minutes > 60
    )
      throw Error("Invalid code limits.");
    if ([...this.codes.values()].filter((c) => c.room === room.id).length >= 10)
      throw Error("Revoke an existing code first.");
    const code = randomBytes(10).toString("hex");
    const entry = {
      id: secret(),
      room: room.id,
      until: Date.now() + minutes * 60000,
      remaining: uses,
    };
    this.codes.set(digest(code), entry);
    return { code, ...entry };
  }
  redeem(id, code) {
    const value =
      typeof code === "string"
        ? code.trim().toLowerCase().replaceAll("-", "")
        : "";
    if (!/^[a-f0-9]{20}$/.test(value))
      throw Error("Enter a valid invitation code.");
    const key = digest(value),
      entry = this.codes.get(key);
    if (!entry || entry.until <= Date.now())
      throw Error("That code expired or was revoked.");
    return this.issue(id, this.find(entry.room), "code", key);
  }
  revoke(owner, roomId, codeId) {
    this.owned(owner, roomId);
    for (const [key, value] of this.codes)
      if (value.id === codeId && value.room === roomId) this.codes.delete(key);
  }
  accessList(owner, roomId) {
    const { online } = this.owned(owner, roomId);
    return this.store.worldAccessList(owner, online.worldId);
  }
  setAccess(owner, roomId, player, status) {
    const room = this.owned(owner, roomId);
    if (
      !["allowed", "banned", "clear"].includes(status) ||
      !room.online.worldId
    )
      throw Error("This world does not support access lists.");
    const id = this.store.findPlayer(player)?.id;
    if (!id) throw Error("Player unavailable.");
    this.store.setWorldAccess(owner, room.online.worldId, id, status);
    if (status === "banned" || (status === "clear" && room.online.whitelist)) {
      for (const guest of room.guests.values())
        if (guest.account?.id === id) {
          if (guest.readyState === WebSocket.OPEN)
            guest.send(
              JSON.stringify({
                type: "ended",
                reason: "The host removed your access to this world.",
              }),
            );
          guest.close(1000, "Access revoked");
        }
    }
    return this.accessList(owner, roomId);
  }
  requestAccess(id, roomId) {
    const room = this.find(roomId),
      owner = room?.host.account.id;
    if (
      !room ||
      room.online.privacy !== "invite" ||
      !this.store.areFriends(owner, id)
    )
      throw Error("That world is unavailable.");
    const key = roomId + ":" + id;
    if (!this.accessRequests.has(key))
      this.accessRequests.set(key, {
        key,
        id,
        owner,
        room: roomId,
        until: Date.now() + 300000,
      });
  }
  resolveAccess(id, key, approve) {
    const request = this.accessRequests.get(key);
    if (request?.owner !== id) throw Error("That request expired.");
    if (!approve) this.accessRequests.delete(key);
    else request.approved = true;
  }
  joinApproved(id, key) {
    const request = this.accessRequests.get(key);
    if (
      request?.id !== id ||
      !request.approved ||
      request.until <= Date.now() ||
      !this.store.areFriends(id, request.owner)
    )
      throw Error("That request expired.");
    return this.issue(id, this.find(request.room), "approved", key);
  }
  snapshot(id) {
    return {
      worlds: [...this.rooms.values()]
        .filter(
          (room) => room.online?.privacy === "public" && this.visible(room, id),
        )
        .map((room) => this.summary(room)),
      recent: this.store
        .recent(id)
        .filter((recent) => !this.store.blocked(id, recent.owner))
        .map((recent) => {
          const room = [...this.rooms.values()].find(
            (r) =>
              r.online &&
              r.host.account.id === recent.owner &&
              r.online.worldId === recent.world &&
              this.visible(r, id),
          );
          return { name: recent.name, visited: recent.visited, room: room?.id };
        }),
      codes: [...this.codes.values()].filter(
        (c) =>
          c.until > Date.now() && this.find(c.room)?.host.account.id === id,
      ),
      access: [...this.accessRequests.values()]
        .filter(
          (r) =>
            r.until > Date.now() &&
            (r.id === id || r.owner === id) &&
            this.store.areFriends(r.id, r.owner),
        )
        .map((r) => ({
          key: r.key,
          room: this.find(r.room)?.online.name,
          approved: r.approved,
          incoming: r.owner === id,
          username: this.store.byId(r.owner === id ? r.id : r.owner).username,
        }))
        .filter((r) => r.room),
    };
  }
  remove(room) {
    for (const map of [this.tickets, this.codes, this.accessRequests])
      for (const [id, value] of map) if (value.room === room.id) map.delete(id);
  }
  sweep(now) {
    for (const map of [this.tickets, this.codes, this.accessRequests])
      for (const [key, item] of map) if (item.until <= now) map.delete(key);
    for (const room of this.rooms.values())
      for (const [id, saved] of room.admissions ?? [])
        if (saved.until <= now) room.admissions.delete(id);
  }
}
