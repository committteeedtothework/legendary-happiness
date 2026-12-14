# DCSMCRAFT online multiplayer

The baseline is the 2.40.1 source release at `9a37f84`. Use a protocol 11 build with the protocol 11 relay. Existing worlds and account keys retain their original formats.

## Baseline findings

The repository’s default branch contained only a README. The 2.40.1 tagged source already had a WebSocket relay, a SQLite friends service, passwordless account keys, host-authoritative gameplay, account-linked guest saves, and Electron packaging. Both ordinary game traffic and player discovery depended on an installed relay. A standalone or Electron build without a configured public service URL had no account endpoint to reach.

The old relay removed the room immediately when the host socket closed. An invited guest needed a new ticket after an interrupted connection. The social rate limiter used the connection address supplied by the reverse proxy, which meant players behind the same proxy could share its connection limit. The original Docker file also omitted a document required by the standalone build, and the dependency lock listed an inconsistent version for the optional macOS `fsevents` package. These issues were identified in the source or reproduced during local builds. There was no public endpoint or production outage log to check.

## Playing together

Open **Multiplayer**, create an account or sign in with a saved account key, and use **Friends** to find a player by username or player ID. Incoming requests and invitations update while the menu is open. You can move an account to another installation using **Multiplayer Settings → Back Up Account** and **Restore Account**. Store the backup privately. It contains the key needed to sign in.

Load a saved world and choose **Open to Multiplayer** from the pause menu. Choose who can join and a limit of two to eight players. Friends can join eligible worlds from their friend entry. Invite-only worlds support friend invitations, access requests, and shareable codes. Public worlds appear under **Play Online**. Game mode, difficulty, PvP, and cheats continue to use the existing world settings. The owner can manage a whitelist and bans under **Multiplayer Settings** after opening a world. The Tab key opens the session roster. Chat supports `/msg`, `/reply`, and `/invite`, alongside the existing game commands.

The owner’s game runs the world and keeps the save. Graceful departure closes a hosted world. After a transient relay interruption, an authenticated host can reclaim the room within 45 seconds. A guest’s reconnect credential is bound to the room, account, and admission method. The relay retains it for 90 seconds after detecting an interrupted guest connection. Automatic retry uses backoff. A reconnect sends the current world and restores the guest from the owner’s account-linked world record. A relay restart clears live rooms and reconnect credentials. Reopen the saved world and rejoin using its current access method.

## Architecture and security

- The operator provides one public HTTPS origin. The native Windows, browser, and desktop builds use outbound WSS to that service. `/social` handles accounts, presence, invitations, and discovery. `/relay` routes game traffic. This path works without an inbound connection to any player’s router and does not need game traffic to negotiate a direct route. The existing spectator feature can still attempt direct WebRTC and fall back to relay video.
- Passwordless ECDSA P-256 challenge-response binds proofs to a service origin. The service stores public keys, issues expiring access tokens over the socket, and keeps token hashes in memory. Account IDs, relationships, privacy preferences, access lists, and recent worlds use SQLite. Codes are random, stored as hashes, and redeemed through account-bound admission tickets. The use limit is enforced when a guest is admitted.
- The relay validates room admission, origin policy when configured, protocol versions, sizes, rates, ownership, and guest command sequence numbers. World owners retain the game’s existing authority. The relay cannot verify decisions made by the owner’s game. Blocking prevents social interactions and future room admission between the owner and blocked player. The relay also applies blocks to player chat.
- Gameplay uses the existing host paths for terrain edits, movement, inventories, block entities, mobs, combat, independent dimensions, and custom abilities. Welcome packets now include the active realm’s generation era and public state instead of serializing the owner’s complete save. Container inventories travel through the existing private menu path, and workstation visuals use the guest’s location. Dynamic state still uses bounded JSON messages, periodic snapshots and edit deltas. Large edit maps and many active entities still need profiling.
- The owner’s game keeps the existing autosave, atomic save, and recovery path. An account can restore the same guest record on another device. The account database does not contain world files. Back up the owner’s world separately using the game’s export action.

## Run and deploy

Use Node 24 and the locked npm dependencies. For loopback development:

```sh
npm ci
npm run build:standalone
HOST=127.0.0.1 npm run friends
```

Open `http://127.0.0.1:8787/` to use the bundled game and automatic service discovery. For deployment, run one long-lived process on a VPS or equivalent host. Point DNS to the host and allow HTTPS and certificate issuance at the operator’s host. Players need no port forwarding. The bundled Compose configuration terminates TLS with Caddy, keeps the relay port on its internal network, and persists SQLite in a named volume. The container serves a small initial browser bundle and loads models and music on demand from cached, content-hashed URLs.

```sh
DCSMCRAFT_DOMAIN=play.example.com docker compose -f server/compose.yaml up -d --build
```

Replace the example with the operator’s real domain. For a Compose volume created by the older root-run image, first back up the database, stop the stack, and transfer ownership of the mounted `/data` files to UID/GID 1000 before starting the new image. Keep `PUBLIC_URL` equal to the public HTTPS origin, including any nonstandard port. With a custom reverse proxy, forward WebSocket upgrades and preserve the canonical origin. Enable `SOCIAL_TRUST_PROXY` only when the relay is reachable exclusively through a trusted proxy that overwrites `X-DCSMCRAFT-Client-IP`. The provided Caddy config does this. For direct TLS, set `TLS_CERT_FILE` and `TLS_KEY_FILE`. Set `SOCIAL_ALLOWED_ORIGINS` to restrict additional browser origins when hosting the game separately. Use `/health` for uptime checks and inspect the operator service logs for connection and process failures.

Build the downloadable packages after selecting the public endpoint. The build-time value is a public URL. Account credentials, TLS private keys, and SQLite files are operator-side data.

```sh
DCSMCRAFT_SOCIAL_URL=https://play.example.com npm run build:standalone
DCSMCRAFT_SOCIAL_URL=https://play.example.com npm run build:desktop
```

The browser game served from the relay discovers the service without a build-time URL. An external static deployment or downloaded app needs the URL baked in for normal players to sign in without entering an address. The Render manifest is an alternative single-instance configuration and requires an operator account and a persistent disk. Keep one replica with the supplied SQLite and room setup.

Use SQLite’s online backup API with the provided utility. Set `SOCIAL_DB` to the live account database and pass a separate backup destination. Copy backups off-host. To restore, stop the service, preserve the current database and its WAL/SHM files, and restore a verified backup to the database path before restarting.

```sh
SOCIAL_DB=/data/friends.sqlite node server/backup-social.mjs /backups/friends.sqlite
```

Budget roughly US$5–15 per month as a starting estimate for a small single-region VPS plus domain registration, backups, and any billable bandwidth. This is a planning estimate. Actual bandwidth depends on gameplay, group size, and spectator use.

## Release status and limits

This worktree contains the code and an operator deployment path. Public activation still requires a domain, a long-running host with a persistent disk, and authorization to deploy and publish rebuilt clients. There is no configured production origin in the local downloads.

Dedicated game simulation, worlds that stay open when the owner exits, full administrator/moderator/visitor roles, and account recovery without the key backup remain incomplete. Existing solo-only encounters and co-op restrictions still apply. Full custom encounter parity, guest latency compensation beyond the existing prediction/reconciliation, and high-scale spatial replication remain incomplete. Hidden browser tabs and suspended devices can throttle or stop the owner simulation. Long-running rooms need the owner’s device and game process available. Existing direct/LAN invitations remain accessible under **Direct Connect**.

The summary in the chat records verified builds, automated tests, and the public-network verification status. Main and the existing mobile deployment were left untouched.

## Verification

- The Chromium integration test used independent browser profiles and the packaged game bundle. It exercised account registration, live friend requests, opening a saved Survival world from Multiplayer, accepting an invitation, independent End and Cinderworld travel, account backup and restore, a guest disconnect, and a host disconnect. The restored guest had the same saved dimension and inventory. World rendering was suppressed in this network test to keep software GPU load out of its timing.
- The Linux Electron account test registered and relaunched using the packaged application’s secure origin and the same profile. The client signed in again with the same persistent account ID.
- The full Node regression run passed 1,243 tests. The 24 targeted Node tests cover TLS/WSS with a trusted test certificate, signed account proofs, admission restrictions, code limits, reconnects, relay messaging, and production asset responses. The local backup utility copied and integrity-checked a SQLite database. The local HTTP service returned protocol 11 from its health check. The relay dependency was upgraded to `ws` 8.23.2, and a runtime npm audit returned zero findings. The development dependency audit still reports 15 advisories, including a critical finding in `cross-spawn`. The deployment image copies only the relay dependency and built game assets from the build.
- The Docker image was built and run as its unprivileged runtime user. A browser loaded the production bundle from the container, discovered its account endpoint automatically, and registered an account. The container served a 5.49 MB JavaScript entry file, with media loaded separately. Compose configuration validation also passed. The Cloud build used its proxy certificate as a temporary build secret.
- Standalone HTML and portable Windows packages were built locally. The Windows package was inspected on Linux. Native Windows execution is unverified. The package uses the development account-service configuration until rebuilt with the actual public origin.
- Two 100-ping loopback runs measured 0.12 ms median and 1.24 ms at the 95th percentile under lighter load, and 0.20 ms median and 52.16 ms at the 95th percentile during concurrent builds and tests. They measure the WebSocket relay’s echo path only. Separate external networks, restrictive routers, real Internet latency and loss, many-player throughput, and the production deployment remain unverified.

The browser build SHA-256 is `31ae72b4831519522d6abba85b977366adcd01de5c1a0ca0167af727f3534518`. The portable Windows build SHA-256 is `7a217d4a2a288b5896ffbc35bc4487d27ba71b7c97c1ec6e3235db54725c2ae7`.

## Files changed

| Area | Files |
| --- | --- |
| Relay and deployment | `server/{relay,protocol,web-files,friends,backup-social}.mjs`, `server/{Dockerfile,Caddyfile,compose.yaml}`, `.dockerignore`, `package.json`, `package-lock.json` |
| Accounts, invites, and world access | `server/{social-hub,social-protocol,social-store,online-rooms}.mjs` |
| Game connection, room snapshots, and menu | `src/{main,multiplayer,multiplayer-world,multiplayer-realms-network,world-interactions,relay-connection,friends-client,friends-panel,chat,ui}.js`, `src/style.css` |
| Tests | `playwright.social.config.js`, `tests/{social-hub,public-relay,graphics-rollback}.test.js`, `tests/browser/{social-worlds,survival-coop}.spec.js`, `tests/desktop/friends.mjs`, `tests/helpers/{online-multiplayer-authorized,multiplayer-authorized,sound-encounters-authorized}.js` |
| Documentation | `README.md`, `FRIENDS-REALMS.md`, `MULTIPLAYER-ONLINE.md` |
