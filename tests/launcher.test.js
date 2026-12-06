import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtemp, readFile, writeFile, mkdir, access } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { EventEmitter } from "node:events";
const require = createRequire(import.meta.url),
  {
    mergeCatalog,
    chooseDownload,
    trustedURL,
    compareVersions,
  } = require("../launcher/catalog.cjs"),
  { DownloadTask } = require("../launcher/network.cjs"),
  {
    Library,
    atomicJSON,
    jsonOr,
    findGameHTML,
  } = require("../launcher/library.cjs");
const hash = (b) => createHash("sha256").update(b).digest("hex");
async function serve(t, handler) {
  const s = createServer(handler);
  await new Promise((r) => s.listen(0, "127.0.0.1", r));
  t.after(() => s.closeAllConnections());
  t.after(() => new Promise((r) => s.close(r)));
  return "http://127.0.0.1:" + s.address().port;
}
function release(version = "2.34.0", assets = []) {
  return {
    tag_name: "v" + version,
    name: "DCSMCRAFT " + version,
    published_at: "2026-12-01T12:00:00Z",
    body: "Original patch notes",
    assets,
  };
}
function asset(name) {
  return {
    name,
    size: 8,
    digest: "sha256:" + "a".repeat(64),
    browser_download_url:
      "https://github.com/committteeedtothework/legendary-happiness/releases/download/v2.34.0/" +
      name,
  };
}
test("catalog discovers all published game versions, historical links and future releases without listing model uploads or drafts", () => {
  const old = release("1.4.1");
  old.body =
    "[Browser](https://raw.githubusercontent.com/committteeedtothework/legendary-happiness/downloads-v1.4.1/downloads/dcsmcraft-build-v1.4.1.zip)";
  const now = release("2.34.0", [
    asset("DCSMCRAFT-2.34.0-Portable.exe"),
    asset("DCSMCRAFT-Browser-2.34.0.zip"),
  ]);
  const next = release("2.99.0", [asset("DCSMCRAFT-2.99.0-Portable.exe")]);
  const result = mergeCatalog([
    old,
    now,
    next,
    { ...next, draft: true, tag_name: "v3.0.0" },
    { tag_name: "verity-model-upload" },
  ]);
  assert.deepEqual(
    result.map((r) => r.version),
    ["2.99.0", "2.34.0", "1.4.1"],
  );
  assert.equal(chooseDownload(result[1], "win32").kind, "portable");
  assert.equal(chooseDownload(result[1], "linux").kind, "html-zip");
  assert.equal(result[2].downloads[0].kind, "html-zip");
  assert.ok(compareVersions("2.10.0", "2.9.0") > 0);
  assert.ok(compareVersions("2.35.0", "2.35.0-beta.10") > 0);
  assert.ok(compareVersions("2.35.0-beta.10", "2.35.0-beta.2") > 0);
});
test("bundled archive covers every one of the 72 earlier published game versions with an official playable URL", async () => {
  const data = JSON.parse(
    await readFile(new URL("../launcher/catalog.json", import.meta.url)),
  );
  assert.ok(data.length >= 72);
  assert.ok(
    data.every(
      (r) => r.downloads.length && r.downloads.every((p) => trustedURL(p.url)),
    ),
  );
  assert.ok(data.some((r) => r.tag === "v1.4.1"));
  assert.ok(data.some((r) => r.tag === "v2.34.0"));
});
test("download policy rejects unrelated repositories, credentials, plaintext and forged CDN hostnames", () => {
  for (const u of [
    "https://github.com/evil/legendary-happiness/a.exe",
    "https://github.com/committteeedtothework/legendary-happiness.evil/a",
    "https://release-assets.githubusercontent.com.evil.com/a",
    "http://github.com/committteeedtothework/legendary-happiness/a",
    "https://user:secret@github.com/committteeedtothework/legendary-happiness/a",
  ])
    assert.equal(trustedURL(u, { cdn: true }), false, u);
  assert.equal(
    trustedURL("https://release-assets.githubusercontent.com/a", { cdn: true }),
    true,
  );
});
test("download verifies SHA256 and length, then reuses a verified package offline", async (t) => {
  const body = Buffer.from("MZ original historical game"),
    url = await serve(t, (_q, r) => {
      r.setHeader("content-length", body.length);
      r.end(body);
    }),
    root = await mkdtemp(join(tmpdir(), "dcsm-launcher-")),
    file = join(root, "game.exe"),
    states = [],
    plan = { url, size: body.length, sha256: hash(body) };
  const task = new DownloadTask(plan, file, {
    local: true,
    notify: (e) => states.push(e.state),
  });
  const result = await task.run();
  assert.equal(result.verified, true);
  assert.deepEqual(await readFile(file), body);
  assert.ok(states.includes("verifying"));
  const cached = new DownloadTask(plan, file, {
    local: true,
    fetchImpl: () => {
      throw Error("Network must not be used");
    },
  });
  assert.equal((await cached.run()).sha256, hash(body));
});
test("partial download resumes from the saved byte and rejects a corrupt download", async (t) => {
  const body = Buffer.from("MZ trustworthy bytes for a release"),
    requests = [],
    url = await serve(t, (q, r) => {
      requests.push(q.headers.range);
      const offset = Number(q.headers.range?.match(/\d+/)?.[0] || 0);
      r.statusCode = offset ? 206 : 200;
      if (offset)
        r.setHeader(
          "content-range",
          `bytes ${offset}-${body.length - 1}/${body.length}`,
        );
      r.setHeader("content-length", body.length - offset);
      r.end(body.subarray(offset));
    }),
    root = await mkdtemp(join(tmpdir(), "dcsm-resume-")),
    file = join(root, "game.exe");
  await writeFile(file + ".part", body.subarray(0, 8));
  await new DownloadTask({ url, size: body.length, sha256: hash(body) }, file, {
    local: true,
  }).run();
  assert.equal(requests[0], "bytes=8-");
  await assert.rejects(
    new DownloadTask(
      { url, size: body.length, sha256: "b".repeat(64) },
      join(root, "bad.exe"),
      { local: true },
    ).run(),
    /checksum/,
  );
  await assert.rejects(access(join(root, "bad.exe")), /ENOENT/);
});
test("a server that ignores Range restarts cleanly instead of appending duplicate bytes", async (t) => {
  const body = Buffer.from("MZ complete game"),
    url = await serve(t, (_q, r) => r.end(body)),
    root = await mkdtemp(join(tmpdir(), "dcsm-range-")),
    file = join(root, "game");
  await writeFile(file + ".part", body.subarray(0, 4));
  await new DownloadTask({ url, size: body.length, sha256: hash(body) }, file, {
    local: true,
  }).run();
  assert.deepEqual(await readFile(file), body);
});
test("pause stops incoming data, resumes with Range and cancellation clears the partial download", async (t) => {
  const body = Buffer.alloc(64000, 7),
    offsets = [],
    url = await serve(t, (q, r) => {
      const n = Number(q.headers.range?.match(/\d+/)?.[0] || 0);
      offsets.push(n);
      r.statusCode = n ? 206 : 200;
      r.setHeader("content-length", body.length - n);
      if (n)
        r.setHeader(
          "content-range",
          `bytes ${n}-${body.length - 1}/${body.length}`,
        );
      let pos = n;
      const timer = setInterval(() => {
        if (pos >= body.length) {
          clearInterval(timer);
          r.end();
        } else {
          r.write(body.subarray(pos, pos + 2000));
          pos += 2000;
        }
      }, 3);
      r.on("close", () => clearInterval(timer));
    }),
    root = await mkdtemp(join(tmpdir(), "dcsm-pause-")),
    file = join(root, "game");
  let paused = false;
  const task = new DownloadTask(
    { url, size: body.length, sha256: hash(body) },
    file,
    {
      local: true,
      notify: (e) => {
        if (e.state === "downloading" && e.downloaded > 0 && !paused) {
          paused = true;
          task.pause();
        }
        if (e.state === "paused") setTimeout(() => task.resume(), 20);
      },
    },
  );
  await task.run();
  assert.equal(paused, true);
  assert.ok(offsets.some((n) => n > 0));
  const cancel = new DownloadTask(
    { url, size: body.length },
    join(root, "cancel"),
    {
      local: true,
      notify: (e) => {
        if (e.state === "downloading" && e.downloaded) cancel.cancel();
      },
    },
  );
  await assert.rejects(cancel.run(), /cancelled/);
  await assert.rejects(access(join(root, "cancel.part")), /ENOENT/);
});
test("atomic library reads recover a previous valid state without discarding installations", async () => {
  const root = await mkdtemp(join(tmpdir(), "dcsm-state-")),
    file = join(root, "library.json");
  await atomicJSON(file, { id: 1 });
  await atomicJSON(file, { id: 2 });
  await writeFile(file, "broken");
  assert.deepEqual(await jsonOr(file, null), { id: 1 });
});
test("HTML archives keep a dedicated executable and independent worlds; uninstall never removes worlds", async (t) => {
  const body = Buffer.from("<!doctype html><title>Version</title>"),
    url = await serve(t, (_q, r) => r.end(body)),
    root = await mkdtemp(join(tmpdir(), "dcsm-install-")),
    runtime = join(root, "runtime");
  await mkdir(join(runtime, "resources"), { recursive: true });
  await writeFile(join(runtime, "electron"), "runtime");
  await writeFile(join(runtime, "resources", "app.asar"), "app");
  const catalog = [
      {
        tag: "v1.0.0",
        version: "1.0.0",
        downloads: [
          {
            url,
            name: "DCSMCRAFT-Standalone-v1.0.0.html",
            kind: "html",
            sha256: hash(body),
            size: body.length,
          },
        ],
      },
    ],
    children = [];
  const lib = new Library(join(root, "library"), {
    bundled: catalog,
    local: true,
    platform: "linux",
    runtimeRoot: runtime,
    executable: join(runtime, "electron"),
    spawn: (exe, args, opts) => {
      const child = new EventEmitter();
      child.pid = 123;
      children.push({ exe, args, opts, child });
      return child;
    },
  });
  await lib.init();
  const a = await lib.create("v1.0.0", "One"),
    b = await lib.create("v1.0.0", "Two");
  await lib.install(a.id);
  const meta = JSON.parse(
    await readFile(
      join(lib.installDir(a.id), "game", "version-runner.json"),
      "utf8",
    ),
  );
  assert.equal(meta.profile, join(lib.installDir(a.id), "worlds"));
  assert.ok(meta.entry.includes("payload"));
  await mkdir(meta.profile);
  await writeFile(join(meta.profile, "world-backup.json"), "keep");
  await lib.launch(a.id);
  assert.ok(children[0].exe.endsWith("DCSMCRAFT-1.0.0"));
  assert.equal(children[0].opts.env.DCSMCRAFT_USER_DATA, meta.profile);
  await assert.rejects(lib.launch(a.id), /already running/);
  await assert.rejects(lib.remove(a.id), /Close/);
  children[0].child.emit("exit", 0);
  await lib.remove(a.id);
  assert.equal(
    await readFile(join(meta.profile, "world-backup.json"), "utf8"),
    "keep",
  );
  assert.ok(!lib.get(b.id).installed);
  await assert.rejects(async () => lib.installDir("../escape"), /Invalid/);
});
test("catalog fetch failure keeps cached versions and installed games usable", async () => {
  const root = await mkdtemp(join(tmpdir(), "dcsm-offline-"));
  const bundled = [{ tag: "v1.0.0", version: "1.0.0", downloads: [] }];
  const lib = new Library(root, {
    bundled,
    fetchImpl: () => {
      throw Error("offline");
    },
  });
  await lib.init();
  await assert.rejects(lib.refresh(), /offline/);
  assert.equal(lib.snapshot().offline, true);
  assert.equal(lib.snapshot().catalog[0].tag, "v1.0.0");
});

test("Windows installs the exact portable EXE and reserves concurrent launches with a separate save profile", async (t) => {
  const bytes = Buffer.from("MZ exact published Windows executable");
  const url = await serve(t, (_q, r) => {
    r.setHeader("content-length", bytes.length);
    r.end(bytes);
  });
  const root = await mkdtemp(join(tmpdir(), "dcsm-windows-")),
    children = [];
  const lib = new Library(root, {
    platform: "win32",
    local: true,
    bundled: [
      {
        tag: "v4.0.0",
        version: "4.0.0",
        downloads: [
          {
            name: "DCSMCRAFT-4.0.0-Portable.exe",
            kind: "portable",
            url,
            sha256: hash(bytes),
            size: bytes.length,
          },
        ],
      },
    ],
    spawn: (exe, args, opts) => {
      const child = new EventEmitter();
      child.pid = 456;
      children.push({ exe, args, opts, child });
      return child;
    },
  });
  await lib.init();
  const i = await lib.create("v4.0.0", "Windows profile");
  const first = lib.launch(i.id);
  await assert.rejects(lib.launch(i.id), /already running/);
  await first;
  assert.deepEqual(await readFile(children[0].exe), bytes);
  assert.ok(children[0].exe.endsWith("DCSMCRAFT-4.0.0.exe"));
  assert.deepEqual(children[0].args, []);
  assert.equal(
    children[0].opts.env.DCSMCRAFT_USER_DATA,
    join(lib.installDir(i.id), "worlds"),
  );
  assert.equal("ELECTRON_RUN_AS_NODE" in children[0].opts.env, false);
  assert.equal("DCSMCRAFT_LAUNCHER_DATA" in children[0].opts.env, false);
  assert.equal(lib.get(i.id).installRecord.verified, true);
  children[0].child.emit("exit", 0);
});
