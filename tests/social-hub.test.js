import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocket } from "ws";
import { SocialHub, challengeMessage } from "../server/social-hub.mjs";
import { SocialStore } from "../server/social-store.mjs";
import { createRelay } from "../server/relay.mjs";
import { PROTOCOL } from "../server/protocol.mjs";
import { testCertificate } from "./helpers/tls-fixture.js";
const keypair = () => {
  const p = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  return {
    privateKey: p.privateKey,
    publicKey: p.publicKey.export({ format: "jwk" }),
  };
};
function client(url, options) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, options),
      queue = [],
      wait = [];
    ws.on("message", (b) => {
      const m = JSON.parse(b),
        i = wait.findIndex(
          (w) =>
            w.type === m.type &&
            (w.request === undefined || w.request === m.request),
        );
      if (i < 0) queue.push(m);
      else {
        const w = wait.splice(i, 1)[0];
        clearTimeout(w.timer);
        w.resolve(m);
      }
    });
    ws.once("error", reject);
    ws.once("open", () =>
      resolve({
        ws,
        send: (m) => ws.send(JSON.stringify(m)),
        next: (type, request) =>
          new Promise((resolve, reject) => {
            const i = queue.findIndex(
              (m) =>
                m.type === type &&
                (request === undefined || m.request === request),
            );
            if (i >= 0) return resolve(queue.splice(i, 1)[0]);
            const timer = setTimeout(
              () => reject(Error("Missing " + type)),
              4000,
            );
            wait.push({ type, request, resolve, timer });
          }),
      }),
    );
  });
}
async function setup(t) {
  const social = new SocialHub(),
    relay = createRelay({ social }),
    { port } = await relay.listen(0, "127.0.0.1");
  t.after(() => relay.close());
  return {
    social,
    relay,
    base: `ws://127.0.0.1:${port}`,
    audience: `http://127.0.0.1:${port}`,
  };
}
async function account(
  base,
  audience,
  username,
  pair = keypair(),
  action = "register",
  options,
) {
  const c = await client(base + "/social", options),
    challenge = await c.next("challenge");
  assert.equal(challenge.audience, audience);
  const signature = sign(
    "sha256",
    Buffer.from(
      challengeMessage(challenge.nonce, username, pair.publicKey, audience),
    ),
    { key: pair.privateKey, dsaEncoding: "ieee-p1363" },
  ).toString("base64url");
  c.send({
    request: 1,
    action,
    username,
    publicKey: pair.publicKey,
    signature,
  });
  const r = await c.next("response", 1);
  assert.equal(r.ok, true, r.message);
  let seq = 1;
  return {
    ...c,
    ...r.result,
    pair,
    call: async (action, data = {}) => {
      const request = ++seq;
      c.send({ request, action, ...data });
      return c.next("response", request);
    },
  };
}
test("usernames and key identities are unique, normalized and persisted across database restarts", () => {
  const dir = mkdtempSync(join(tmpdir(), "dcsmcraft-friends-")),
    file = join(dir, "accounts.sqlite");
  try {
    let s = new SocialStore(file);
    const key = keypair().publicKey,
      a = s.register("Alice_123", key);
    assert.equal(a.username, "alice_123");
    assert.throws(() => s.register("ALICE_123", keypair().publicKey), /taken/);
    assert.throws(() => s.register("another", key), /already/);
    assert.throws(() => s.register("<script>", keypair().publicKey), /letters/);
    const b = s.register("bob_player", keypair().publicKey);
    s.request(a.id, b.username);
    assert.throws(() => s.accept(a.id, b.id), /unavailable/);
    s.accept(b.id, a.id);
    s.close();
    s = new SocialStore(file);
    assert.equal(s.byId(a.id).username, "alice_123");
    assert.equal(s.areFriends(a.id, b.id), true);
    s.block(a.id, b.id);
    assert.equal(s.areFriends(a.id, b.id), false);
    assert.throws(() => s.request(b.id, a.username), /unavailable/);
    s.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("real signed sign-in, mutual requests, recipient-only invitation, one-use admission and canonical usernames work without a tunnel", async (t) => {
  const { social, base, audience } = await setup(t),
    a = await account(base, audience, "alice_player"),
    b = await account(base, audience, "bob_player"),
    stranger = await account(base, audience, "mallory_player");
  let r = await a.call("request", { username: "bob_player" });
  assert.equal(r.ok, true);
  r = await b.call("sync");
  assert.equal(r.result.requests[0].incoming, true);
  r = await b.call("accept", { id: a.profile.id });
  assert.equal(r.ok, true);
  const host = await client(base + "/relay");
  host.send({
    type: "create",
    protocol: PROTOCOL,
    name: "Forged",
    hubToken: a.token,
    friendsOnly: true,
  });
  const room = await host.next("created");
  assert.equal(room.players[0].name, "alice_player");
  r = await stranger.call("invite", { id: b.profile.id, room: room.room });
  assert.equal(r.ok, false);
  r = await a.call("invite", { id: b.profile.id, room: room.room });
  assert.equal(r.ok, true);
  const invites = (await b.call("sync")).result.invitations;
  assert.equal(invites.length, 1);
  assert.equal((await stranger.call("sync")).result.invitations.length, 0);
  assert.equal((await stranger.call("join", { id: invites[0].id })).ok, false);
  const ticket = (await b.call("join", { id: invites[0].id })).result;
  const guest = await client(base + "/relay");
  guest.send({
    type: "join",
    protocol: PROTOCOL,
    name: "Spoofed",
    hubToken: b.token,
    room: ticket.room,
    key: ticket.ticket,
  });
  const joined = await guest.next("joined");
  assert.equal(
    joined.players.find((p) => p.id === joined.id).name,
    "bob_player",
  );
  assert.equal((await host.next("peer-join")).accountId, b.profile.id);
  guest.send({ type: "pose", realmEpoch: 7, pose: { x: 1, y: 70, z: 1 } });
  assert.equal((await host.next("pose")).realmEpoch, 7);
  guest.send({
    type: "command",
    realmEpoch: 7,
    seq: 1,
    kind: "attack",
    selected: 0,
    payload: {},
  });
  assert.equal((await host.next("command")).realmEpoch, 7);
  const repeat = await client(base + "/relay");
  repeat.send({
    type: "join",
    protocol: PROTOCOL,
    hubToken: b.token,
    room: ticket.room,
    key: ticket.ticket,
  });
  assert.equal((await repeat.next("error")).message.includes("invalid"), true);
  assert.equal((await a.call("block", { id: b.profile.id })).ok, true);
  assert.equal(
    (await a.call("invite", { id: b.profile.id, room: room.room })).ok,
    false,
  );
  assert.equal(social.identity("not-a-token"), null);
});
test("wrong keys and replayed or cross-service account proofs never authenticate", async (t) => {
  const { base, audience } = await setup(t),
    pair = keypair(),
    a = await account(base, audience, "alice_proof", pair);
  const wrong = await client(base + "/social"),
    c = await wrong.next("challenge"),
    bad = keypair();
  wrong.send({
    request: 1,
    action: "login",
    username: "alice_proof",
    signature: sign(
      "sha256",
      Buffer.from(
        challengeMessage(c.nonce, "alice_proof", pair.publicKey, audience),
      ),
      { key: bad.privateKey, dsaEncoding: "ieee-p1363" },
    ).toString("base64url"),
  });
  assert.equal((await wrong.next("response", 1)).ok, false);
  const good = await account(base, audience, "alice_proof", pair, "login");
  assert.equal(good.profile.id, a.profile.id);
  const cross = await client(base + "/social"),
    cc = await cross.next("challenge");
  cross.send({
    request: 1,
    action: "login",
    username: "alice_proof",
    signature: sign(
      "sha256",
      Buffer.from(
        challengeMessage(
          cc.nonce,
          "alice_proof",
          pair.publicKey,
          "https://another.example",
        ),
      ),
      { key: pair.privateKey, dsaEncoding: "ieee-p1363" },
    ).toString("base64url"),
  });
  assert.equal((await cross.next("response", 1)).ok, false);
});

test("online discovery, access controls, invite codes and reconnect use account-bound admission", async (t) => {
  const { relay, base, audience } = await setup(t);
  const a = await account(base, audience, "world_owner"),
    b = await account(base, audience, "world_friend"),
    c = await account(base, audience, "world_guest");
  await b.call("request", { username: a.profile.id });
  await a.call("accept", { id: b.profile.id });

  const host = await client(base + "/relay");
  host.send({
    type: "create", protocol: PROTOCOL, hubToken: a.token,
    online: { privacy: "friends", name: "Oak Valley", capacity: 3, worldId: "oak-valley" },
  });
  const { room } = await host.next("created");
  assert.equal((await b.call("sync")).result.friends[0].world.id, room);
  assert.equal((await c.call("join-world", { room })).ok, false);

  const code = (await a.call("create-code", { room, uses: 1, minutes: 1 })).result;
  const cTicket = (await c.call("join-code", { code: code.code })).result;
  const join = async (account, { ticket, reconnect } = {}) => {
    const guest = await client(base + "/relay");
    guest.send({ type: "join", protocol: PROTOCOL, room, hubToken: account.token, key: ticket, reconnect });
    return guest;
  };
  const wrong = await join(b, cTicket);
  assert.match((await wrong.next("error")).message, /invalid/i);
  const guest = await join(c, cTicket);
  const admitted = await guest.next("joined");
  assert.equal(admitted.capacity, 3);
  assert.equal((await host.next("peer-join")).accountId, c.profile.id);
  assert.equal((await c.call("sync")).result.recent[0].name, "Oak Valley");
  assert.equal((await b.call("join-code", { code: code.code })).ok, false);
  assert.equal((await c.call("sync")).result.recent[0].room, undefined);

  const departed = new Promise((resolve) => guest.ws.once("close", resolve));
  relay.rooms.get(room).guests.values().next().value.terminate();
  await departed;
  const resumed = await join(c, { reconnect: admitted.reconnect });
  assert.notEqual((await resumed.next("joined")).id, admitted.id);
  await a.call("block", { id: c.profile.id });
  const blocked = await join(c, { reconnect: admitted.reconnect });
  assert.match((await blocked.next("error")).message, /invalid/i);

  await a.call("preferences", { values: { visibility: "hidden", requests: "nobody" } });
  assert.equal((await b.call("sync")).result.friends[0].presence, "offline");
  assert.equal((await b.call("sync")).result.friends[0].world, undefined);
  assert.equal((await b.call("join-world", { room })).ok, true);
});

test("private worlds decline admission and invite-only access requires approval", async (t) => {
  const { base, audience } = await setup(t);
  const a = await account(base, audience, "private_owner"),
    b = await account(base, audience, "private_friend");
  await b.call("request", { username: a.profile.username });
  await a.call("accept", { id: b.profile.id });
  const open = async (privacy) => {
    const host = await client(base + "/relay");
    host.send({ type: "create", protocol: PROTOCOL, hubToken: a.token, online: { privacy } });
    return { host, room: (await host.next("created")).room };
  };
  const privateWorld = await open("private");
  assert.equal((await b.call("join-world", { room: privateWorld.room })).ok, false);
  assert.equal((await a.call("invite", { room: privateWorld.room, id: b.profile.id })).ok, false);
  assert.equal((await a.call("create-code", { room: privateWorld.room, uses: 1, minutes: 1 })).ok, false);
  privateWorld.host.ws.close();
  await new Promise((resolve) => privateWorld.host.ws.once("close", resolve));

  const { room } = await open("invite");
  await b.call("request-access", { room });
  const request = (await a.call("sync")).result.access[0];
  assert.equal(request.incoming, true);
  assert.equal((await b.call("approve-access", { id: request.key })).ok, false);
  assert.equal((await b.call("join-approved", { id: request.key })).ok, false);
  assert.equal((await a.call("approve-access", { id: request.key })).ok, true);
  assert.equal((await b.call("join-approved", { id: request.key })).result.room, room);
});

test("an online host can resume the same room without evicting connected guests", async (t) => {
  const { relay, base, audience } = await setup(t);
  const a = await account(base, audience, "reconnect_owner"),
    b = await account(base, audience, "reconnect_guest");
  const host = await client(base + "/relay");
  host.send({ type: "create", protocol: PROTOCOL, hubToken: a.token, online: { privacy: "public" } });
  const created = await host.next("created");
  const { room, ticket } = (await b.call("join-world", { room: created.room })).result;
  const guest = await client(base + "/relay");
  guest.send({ type: "join", protocol: PROTOCOL, hubToken: b.token, room, key: ticket });
  const joined = await guest.next("joined");
  await host.next("peer-join");

  relay.rooms.get(room).host.terminate();
  await guest.next("host-reconnecting");
  const replacement = await client(base + "/relay");
  replacement.send({ type: "resume-host", protocol: PROTOCOL, hubToken: a.token, room, hostRecovery: created.hostRecovery });
  assert.equal((await replacement.next("created")).id, created.id);
  assert.equal((await replacement.next("peer-join")).id, joined.id);
  replacement.send({ type: "welcome", to: joined.id, world: { seed: "resume" } });
  assert.deepEqual((await guest.next("welcome")).world, { seed: "resume" });

  await b.call("logout");
  assert.equal(relay.rooms.get(room).guests.size, 1);
});

test("whitelists and bans take precedence over public discovery and survive account database restarts", async (t) => {
  const { base, audience } = await setup(t);
  const a = await account(base, audience, "listed_owner"),
    b = await account(base, audience, "listed_guest");
  const host = await client(base + "/relay");
  host.send({ type: "create", protocol: PROTOCOL, hubToken: a.token,
    online: { privacy: "public", whitelist: true, worldId: "listed-world" } });
  const { room } = await host.next("created");
  assert.equal((await b.call("sync")).result.worlds.length, 0);
  const access = { room, player: b.profile.id };
  assert.equal((await b.call("set-world-access", { ...access, status: "allowed" })).ok, false);
  assert.equal((await a.call("set-world-access", { ...access, status: "allowed" })).ok, true);
  assert.equal((await b.call("sync")).result.worlds[0].id, room);
  const ticket = (await b.call("join-world", { room })).result.ticket;
  assert.equal((await a.call("set-world-access", { ...access, status: "banned" })).result[0].status, "banned");
  const blocked = await client(base + "/relay");
  blocked.send({ type: "join", protocol: PROTOCOL, hubToken: b.token, room, key: ticket });
  assert.match((await blocked.next("error")).message, /invalid/i);

  const directory = mkdtempSync(join(tmpdir(), "dcsmcraft-world-access-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const filename = join(directory, "accounts.sqlite");
  let store = new SocialStore(filename);
  const owner = store.register("sqlite_owner", keypair().publicKey).id;
  const visitor = store.register("sqlite_visitor", keypair().publicKey).id;
  store.setWorldAccess(owner, "my-world", visitor, "banned");
  store.setPreferences(owner, { visibility: "hidden" });
  store.close();
  store = new SocialStore(filename);
  assert.equal(store.worldAccess(owner, "my-world", visitor), "banned");
  assert.equal(store.preferences(owner).visibility, "hidden");
  store.close();
});

test("the same TLS origin serves signed accounts and authenticated worlds", async (t) => {
  const tls = testCertificate();
  const relay = createRelay({ tls, social: new SocialHub() });
  t.after(async () => {
    await relay.close();
    tls.close();
  });
  const { port } = await relay.listen(0, "127.0.0.1");
  const audience = "https://127.0.0.1:" + port;
  const base = "wss://127.0.0.1:" + port;
  const trust = { ca: tls.cert, origin: audience };
  const hostAccount = await account(base, audience, "tls_owner", keypair(), "register", trust);
  const guestAccount = await account(base, audience, "tls_guest", keypair(), "register", trust);
  const host = await client(base + "/relay", trust);
  host.send({ type: "create", protocol: PROTOCOL, hubToken: hostAccount.token, online: { privacy: "public" } });
  const { room } = await host.next("created");
  const { ticket } = (await guestAccount.call("join-world", { room })).result;
  const guest = await client(base + "/relay", trust);
  guest.send({ type: "join", protocol: PROTOCOL, hubToken: guestAccount.token, room, key: ticket });
  const { id } = await guest.next("joined");
  assert.equal((await host.next("peer-join")).id, id);
});
