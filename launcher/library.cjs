const fs = require("node:fs/promises"),
  path = require("node:path"),
  crypto = require("node:crypto");
const { createReadStream } = require("node:fs");
const {
  RELEASES_URL,
  VERSION,
  mergeCatalog,
  chooseDownload,
} = require("./catalog.cjs");
const { readJSON, DownloadTask } = require("./network.cjs");
const runtimeFS = (() => {
  try {
    return require("original-fs").promises;
  } catch {
    return fs;
  }
})();
const safeID = (id) =>
  typeof id === "string" && /^[a-zA-Z0-9_-]{1,90}$/.test(id);
async function atomicJSON(file, value) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const temp = file + ".tmp-" + crypto.randomUUID();
  await fs.writeFile(temp, JSON.stringify(value, null, 2) + "\n");
  try {
    await fs.copyFile(file, file + ".backup");
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  await fs.rename(temp, file);
}
async function jsonOr(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return fallback;
    try {
      return JSON.parse(await fs.readFile(file + ".backup", "utf8"));
    } catch {
      throw Error(
        "The launcher library could not be read. Your installations and worlds remain on disk.",
      );
    }
  }
}
async function linkRuntime(
  source,
  target,
  { skip = new Set(), root = true } = {},
) {
  await runtimeFS.mkdir(target, { recursive: true });
  for (const item of await runtimeFS.readdir(source, { withFileTypes: true })) {
    if (root && skip.has(item.name)) continue;
    if (item.isSymbolicLink()) continue;
    const from = path.join(source, item.name),
      to = path.join(target, item.name);
    if (item.isDirectory()) await linkRuntime(from, to, { skip, root: false });
    else if (item.isFile()) {
      try {
        await runtimeFS.link(from, to);
      } catch {
        await runtimeFS.copyFile(from, to);
      }
    }
  }
}
async function findGameHTML(root) {
  const files = [];
  async function walk(dir, depth) {
    if (depth > 6) return;
    for (const e of await fs.readdir(dir, { withFileTypes: true })) {
      if (e.isSymbolicLink())
        throw Error("The game archive contains an unsupported symbolic link.");
      const p = path.join(dir, e.name);
      if (e.isDirectory()) await walk(p, depth + 1);
      else if (/\.html?$/i.test(e.name)) files.push(p);
    }
  }
  await walk(root, 0);
  const rank = (f) => {
    const b = path.basename(f).toLowerCase();
    return b === "dcsmcraft.html"
      ? 0
      : b.includes("standalone")
        ? 1
        : b === "index.html"
          ? 2
          : 9;
  };
  files.sort((a, b) => rank(a) - rank(b) || a.length - b.length);
  if (!files.length || rank(files[0]) === 9)
    throw Error("This archive does not contain a playable game page.");
  return files[0];
}
class Library {
  constructor(
    root,
    {
      bundled = [],
      notify = () => {},
      platform = process.platform,
      runtimeRoot,
      executable,
      extract,
      local = false,
      fetchImpl = fetch,
      spawn = require("node:child_process").spawn,
    } = {},
  ) {
    Object.assign(this, {
      root,
      bundled,
      notify,
      platform,
      runtimeRoot,
      executable,
      extract,
      local,
      fetchImpl,
      spawn,
    });
    this.tasks = new Map();
    this.games = new Map();
    this.launching = new Set();
    this.active = false;
  }
  async init() {
    await fs.mkdir(this.root, { recursive: true });
    this.state = await jsonOr(path.join(this.root, "library.json"), {
      version: 1,
      installations: [],
      selected: null,
      checkOnStartup: true,
      playerName: "Explorer",
    });
    if (this.state.version !== 1 || !Array.isArray(this.state.installations))
      throw Error(
        "This launcher library version is unsupported. Your worlds remain on disk.",
      );
    this.catalog = mergeCatalog(
      [],
      await jsonOr(path.join(this.root, "catalog.json"), this.bundled),
    );
    this.state.installations = this.state.installations.filter(
      (i) => i && safeID(i.id) && VERSION.test(i.tag || ""),
    );
    for (const i of this.state.installations) {
      const record = await jsonOr(
        path.join(this.installDir(i.id), "installed.json"),
        null,
      );
      const valid =
        record &&
        typeof record.executable === "string" &&
        path.basename(record.executable) === record.executable;
      i.installed =
        !!valid &&
        (await fs
          .access(path.join(this.installDir(i.id), "game", record.executable))
          .then(
            () => true,
            () => false,
          ));
      i.installRecord = valid ? record : null;
    }
    return this.snapshot();
  }
  installDir(id) {
    if (!safeID(id)) throw Error("Invalid installation.");
    return path.join(this.root, "installations", id);
  }
  get(id) {
    const i = this.state.installations.find((x) => x.id === id);
    if (!i) throw Error("Choose an installation first.");
    return i;
  }
  release(tag) {
    const r = this.catalog.find((x) => x.tag === tag);
    if (!r) throw Error("This version is not in the version library.");
    return r;
  }
  async persist() {
    const data = {
      ...this.state,
      installations: this.state.installations.map(
        ({ installRecord, installed, ...i }) => i,
      ),
    };
    await atomicJSON(path.join(this.root, "library.json"), data);
  }
  snapshot() {
    return {
      catalog: this.catalog,
      installations: this.state.installations.map((i) => ({
        ...i,
        running: this.games.has(i.id),
      })),
      selected: this.state.selected,
      checkOnStartup: this.state.checkOnStartup,
      playerName: this.state.playerName,
      tasks: [...this.tasks].map(([id, t]) => ({
        id,
        state: t.state,
        downloaded: t.downloaded,
        total: t.total,
      })),
      offline: !!this.offline,
      lastChecked: this.lastChecked || null,
    };
  }
  changed() {
    this.notify({ type: "library", library: this.snapshot() });
  }
  async refresh() {
    const releases = [];
    try {
      for (let page = 1; page <= 10; page++) {
        const { value } = await readJSON(
          `${RELEASES_URL}?per_page=100&page=${page}`,
          {
            local: this.local,
            fetchImpl: this.fetchImpl,
            signal: AbortSignal.timeout(20000),
          },
        );
        if (!Array.isArray(value))
          throw Error("GitHub returned an invalid version list.");
        releases.push(...value);
        if (value.length < 100) break;
      }
      this.catalog = mergeCatalog(releases, this.catalog);
      await atomicJSON(path.join(this.root, "catalog.json"), this.catalog);
      this.offline = false;
      this.lastChecked = new Date().toISOString();
      this.changed();
      return this.snapshot();
    } catch (e) {
      this.offline = true;
      this.changed();
      throw e;
    }
  }
  async create(tag, name) {
    const r = this.release(tag);
    if (!chooseDownload(r, this.platform))
      throw Error("This release has no playable download.");
    name =
      String(name || "DCSMCRAFT " + r.version)
        .trim()
        .slice(0, 60) || "DCSMCRAFT " + r.version;
    const i = {
      id: crypto.randomUUID(),
      tag: r.tag,
      name,
      createdAt: new Date().toISOString(),
      installed: false,
    };
    this.state.installations.push(i);
    this.state.selected = i.id;
    await this.persist();
    this.changed();
    return i;
  }
  async select(id) {
    this.get(id);
    this.state.selected = id;
    await this.persist();
    this.changed();
  }
  async settings({ checkOnStartup, playerName } = {}) {
    if (typeof checkOnStartup === "boolean")
      this.state.checkOnStartup = checkOnStartup;
    if (typeof playerName === "string")
      this.state.playerName = playerName.trim().slice(0, 24) || "Explorer";
    await this.persist();
    this.changed();
  }
  async install(id) {
    const item = this.get(id);
    if (item.installed) return item;
    if (this.active)
      throw Error("Finish or cancel the current download first.");
    const r = this.release(item.tag),
      plan = chooseDownload(r, this.platform);
    if (!plan) throw Error("There is no compatible download for this release.");
    this.active = true;
    const base = this.installDir(id),
      stage = path.join(base, "game.pending"),
      target = path.join(base, "game"),
      cache = path.join(
        this.root,
        "downloads",
        item.tag + "-" + plan.name.replace(/[^a-z0-9._-]/gi, "_"),
      );
    await fs.mkdir(base, { recursive: true });
    const task = new DownloadTask(plan, cache, {
      notify: (e) => this.notify({ type: "download", id, ...e }),
      local: this.local,
      fetchImpl: this.fetchImpl,
    });
    this.tasks.set(id, task);
    this.changed();
    try {
      const result = await task.run();
      if (task.cancelled) throw Error("Download cancelled.");
      task.emit("installing");
      await runtimeFS.rm(stage, {
        recursive: true,
        force: true,
        maxRetries: 4,
        retryDelay: 200,
      });
      await fs.mkdir(stage, { recursive: true });
      let executable, html;
      if (plan.kind === "portable") {
        const handle = await fs.open(cache, "r"),
          sig = Buffer.alloc(2);
        try {
          await handle.read(sig, 0, 2, 0);
        } finally {
          await handle.close();
        }
        if (sig.toString() !== "MZ")
          throw Error("The downloaded Windows executable is invalid.");
        executable = "DCSMCRAFT-" + r.version + ".exe";
        await fs.copyFile(cache, path.join(stage, executable));
      } else {
        const payload = path.join(stage, "payload");
        await fs.mkdir(payload, { recursive: true });
        if (plan.kind === "html")
          await fs.copyFile(cache, path.join(payload, "DCSMCRAFT.html"));
        else {
          if (!this.extract) throw Error("Archive extraction is unavailable.");
          let bytes = 0;
          await this.extract(cache, {
            dir: payload,
            onEntry: (entry) => {
              bytes += entry.uncompressedSize || 0;
              if (bytes > 3 * 1024 ** 3)
                throw Error(
                  "The game archive expands beyond the supported size.",
                );
            },
          });
        }
        html = path.relative(stage, await findGameHTML(payload));
        const sourceExe = path.basename(this.executable),
          skip = new Set([sourceExe, "version-runner.json", "installed.json"]);
        await linkRuntime(this.runtimeRoot, stage, { skip });
        executable =
          this.platform === "win32"
            ? "DCSMCRAFT-" + r.version + ".exe"
            : "DCSMCRAFT-" + r.version;
        try {
          await fs.link(this.executable, path.join(stage, executable));
        } catch {
          await fs.copyFile(this.executable, path.join(stage, executable));
        }
        if (this.platform !== "win32")
          await fs.chmod(path.join(stage, executable), 0o755);
        await fs.writeFile(
          path.join(stage, "version-runner.json"),
          JSON.stringify({
            version: r.version,
            entry: html,
            profile: path.join(base, "worlds"),
            installationId: id,
          }),
        );
      }
      if (task.cancelled) throw Error("Download cancelled.");
      await runtimeFS.rm(target, {
        recursive: true,
        force: true,
        maxRetries: 4,
        retryDelay: 200,
      });
      await fs.rename(stage, target);
      const record = {
        version: r.version,
        tag: r.tag,
        kind: plan.kind,
        executable,
        html,
        sha256: result.sha256,
        verified: result.verified,
        bytes: result.bytes,
        installedAt: new Date().toISOString(),
      };
      await atomicJSON(path.join(base, "installed.json"), record);
      item.installed = true;
      item.installRecord = record;
      await this.persist();
      task.emit("ready");
      this.changed();
      return item;
    } catch (e) {
      await runtimeFS.rm(stage, {
        recursive: true,
        force: true,
        maxRetries: 4,
        retryDelay: 200,
      });
      this.notify({
        type: "download",
        id,
        state: task.cancelled ? "cancelled" : "error",
        error: e.message,
      });
      throw e;
    } finally {
      this.tasks.delete(id);
      this.active = false;
      this.changed();
    }
  }
  control(id, action) {
    const t = this.tasks.get(id);
    if (!t) throw Error("There is no active download.");
    if (!["pause", "resume", "cancel"].includes(action))
      throw Error("Unknown download action.");
    t[action]();
  }
  async launch(id) {
    const i = this.get(id);
    if (this.games.has(id) || this.launching.has(id))
      throw Error("This installation is already running.");
    this.launching.add(id);
    try {
      if (!i.installed) await this.install(id);
      const record = await jsonOr(
        path.join(this.installDir(id), "installed.json"),
        null,
      );
      if (
        !record ||
        !record.executable ||
        path.basename(record.executable) !== record.executable
      )
        throw Error("This installation needs to be repaired.");
      const executable = path.join(
        this.installDir(id),
        "game",
        record.executable,
      );
      await fs.access(executable);
      const profile = path.join(this.installDir(id), "worlds");
      await fs.mkdir(profile, { recursive: true });
      const args =
        process.env.DCSMCRAFT_LAUNCHER_TESTING === "1" &&
        this.platform !== "win32"
          ? [
              "--no-sandbox",
              "--ozone-platform=headless",
              "--use-angle=swiftshader",
              "--enable-unsafe-swiftshader",
              ...(/^\d{4,5}$/.test(
                process.env.DCSMCRAFT_LAUNCHER_TEST_GAME_PORT || "",
              )
                ? [
                    "--remote-debugging-address=127.0.0.1",
                    "--remote-debugging-port=" +
                      process.env.DCSMCRAFT_LAUNCHER_TEST_GAME_PORT,
                  ]
                : []),
            ]
          : [];
      const childEnv = { ...process.env, DCSMCRAFT_USER_DATA: profile };
      delete childEnv.ELECTRON_RUN_AS_NODE;
      delete childEnv.DCSMCRAFT_LAUNCHER_DATA;
      const child = this.spawn(executable, args, {
        cwd: path.dirname(executable),
        env: childEnv,
        stdio: "ignore",
        detached: false,
        windowsHide: false,
      });
      this.games.set(id, child);
      this.changed();
      child.once("error", (e) => {
        this.games.delete(id);
        this.notify({
          type: "error",
          error: "Could not start the game: " + e.message,
        });
        this.changed();
      });
      child.once("exit", () => {
        this.games.delete(id);
        this.changed();
      });
      return { pid: child.pid };
    } finally {
      this.launching.delete(id);
    }
  }
  async remove(id) {
    const i = this.get(id);
    if (this.games.has(id) || this.tasks.has(id))
      throw Error("Close this game or cancel its download first.");
    await runtimeFS.rm(path.join(this.installDir(id), "game"), {
      recursive: true,
      force: true,
      maxRetries: 4,
      retryDelay: 200,
    });
    await fs.rm(path.join(this.installDir(id), "installed.json"), {
      force: true,
    });
    i.installed = false;
    delete i.installRecord;
    await this.persist();
    this.changed();
    return true;
  }
}
module.exports = {
  Library,
  atomicJSON,
  jsonOr,
  linkRuntime,
  findGameHTML,
  safeID,
};
