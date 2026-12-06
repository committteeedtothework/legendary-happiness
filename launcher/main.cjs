const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  Menu,
  protocol,
  net,
  shell,
  session,
} = require("electron");
const fs = require("node:fs/promises"),
  path = require("node:path");
const { pathToFileURL } = require("node:url");
const { Library } = require("./library.cjs");
const { trustedURL } = require("./catalog.cjs");
const extract = require("extract-zip");
const APP_VERSION = "1.0.0";
let window,
  library,
  gameMode = false,
  runner,
  closing = false,
  saving = false;
const exeDir = path.dirname(process.execPath),
  dataRoot =
    process.env.DCSMCRAFT_LAUNCHER_DATA ||
    path.join(
      process.env.LOCALAPPDATA || app.getPath("appData"),
      "DCSMCRAFT",
      "Launcher",
    );
try {
  runner = JSON.parse(
    require("node:fs").readFileSync(
      path.join(exeDir, "version-runner.json"),
      "utf8",
    ),
  );
  gameMode = !!runner?.entry;
} catch {}
if (gameMode) {
  if (
    !/^\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/i.test(runner.version || "") ||
    typeof runner.profile !== "string" ||
    path.resolve(runner.profile) !== path.join(path.dirname(exeDir), "worlds")
  )
    throw Error("This game installation is invalid.");
  app.setPath("userData", runner.profile);
  app.setName("DCSMCRAFT " + runner.version);
} else {
  app.setPath("userData", path.join(dataRoot, "app-profile"));
  app.setName("DCSMCRAFT Launcher");
}
app.enableSandbox();
protocol.registerSchemesAsPrivileged([
  {
    scheme: "dcsmcraft-library",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);
function relativeFile(url, root) {
  try {
    const u = new URL(url);
    if (u.protocol !== "dcsmcraft-library:" || u.hostname !== "app")
      return null;
    const part = decodeURIComponent(u.pathname);
    if (part.includes("\0") || part.includes("\\")) return null;
    const p = path.resolve(root, "." + part);
    if (p !== root && !p.startsWith(root + path.sep)) return null;
    return p;
  } catch {
    return null;
  }
}
function senderOK(e) {
  return (
    window &&
    !window.isDestroyed() &&
    e.sender === window.webContents &&
    e.senderFrame === window.webContents.mainFrame &&
    e.senderFrame.url.startsWith("dcsmcraft-library://app/")
  );
}
function notify(event) {
  if (window && !window.isDestroyed())
    window.webContents.send("library:event", event);
}
function handler(name, fn) {
  ipcMain.handle("library:" + name, (e, ...args) => {
    if (!senderOK(e)) throw Error("This window cannot control the launcher.");
    return fn(...args);
  });
}
async function safeGameClose(event) {
  if (closing) return;
  event.preventDefault();
  if (saving) return;
  saving = true;
  try {
    await window.webContents.executeJavaScript(
      `(async()=>{const g=window.dcsmcraft;if(g?.active&&g.world&&!g.multiplayer?.isGuest){g.pause?.();let r=await g.save();if(g.saving&&typeof g.saving.then==='function')await g.saving;if(!r&&g.store?.save&&g.snapshot)r=await g.store.save(g.snapshot());if(r&&r.status&&r.status!=='durable')throw Error('Your world has not been saved to disk.');}})()`,
    );
    closing = true;
    window.close();
  } catch (e) {
    const r = await dialog.showMessageBox(window, {
      type: "error",
      title: "Could not save",
      message: "Your world could not be saved.",
      detail: e.message,
      buttons: ["Retry", "Cancel", "Quit Without Saving"],
      defaultId: 0,
      cancelId: 1,
    });
    saving = false;
    if (r.response === 0) return safeGameClose(event);
    if (r.response === 2) {
      closing = true;
      window.close();
    }
  }
}
async function start() {
  Menu.setApplicationMenu(null);
  const gameEntry = gameMode ? path.resolve(exeDir, runner.entry) : null;
  if (
    gameMode &&
    !gameEntry.startsWith(path.join(exeDir, "payload") + path.sep)
  )
    throw Error("The game page is outside its installation.");
  const root = gameMode ? path.dirname(gameEntry) : __dirname;
  const partition = gameMode ? "persist:dcsmcraft-game" : "persist:launcher";
  const ses = session.fromPartition(partition);
  ses.protocol.handle("dcsmcraft-library", (request) => {
    const file = relativeFile(request.url, root);
    if (!file) return new Response("Not found", { status: 404 });
    return net.fetch(pathToFileURL(file).href);
  });
  ses.setPermissionRequestHandler((_w, p, cb) =>
    cb(
      gameMode &&
        ["fullscreen", "pointerLock", "clipboard-sanitized-write"].includes(p),
    ),
  );
  ses.setPermissionCheckHandler(
    (_w, p) =>
      gameMode &&
      ["fullscreen", "pointerLock", "clipboard-sanitized-write"].includes(p),
  );
  window = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 620,
    title: gameMode ? "DCSMCRAFT " + runner.version : "DCSMCRAFT Launcher",
    backgroundColor: "#232323",
    show: false,
    icon: path.join(__dirname, "icon.png"),
    webPreferences: {
      preload: path.join(
        __dirname,
        gameMode ? "game-preload.cjs" : "preload.cjs",
      ),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      partition,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (e, u) => {
    if (!u.startsWith("dcsmcraft-library://app/")) e.preventDefault();
  });
  window.once("ready-to-show", () => window.show());
  if (gameMode) {
    window.on("close", safeGameClose);
    ipcMain.on("dcsmcraft:quit", (e) => {
      if (senderOK(e)) window.close();
    });
    ipcMain.handle("dcsmcraft:toggle-fullscreen", (e) => {
      if (!senderOK(e)) return false;
      window.setFullScreen(!window.isFullScreen());
      return window.isFullScreen();
    });
    window.webContents.on("before-input-event", (e, i) => {
      if (
        i.type === "keyDown" &&
        !i.isAutoRepeat &&
        (i.key === "F11" || (i.key === "Enter" && i.alt))
      ) {
        e.preventDefault();
        window.setFullScreen(!window.isFullScreen());
      }
    });
    await window.loadURL(
      "dcsmcraft-library://app/" + encodeURIComponent(path.basename(gameEntry)),
    );
    return;
  }
  // Chromium cancels net.fetch's manual redirects. Follow them natively while
  // checking every network hop before it leaves the official repository/CDNs.
  session.defaultSession.webRequest.onBeforeRequest(
    { urls: ["https://*/*", "http://*/*"] },
    (details, callback) =>
      callback({ cancel: !trustedURL(details.url, { cdn: true }) }),
  );
  const releaseFetch = (url, options) =>
    net.fetch(url, { ...options, redirect: "follow" });
  let bundled = JSON.parse(
    await fs.readFile(
      process.env.DCSMCRAFT_LAUNCHER_TESTING === "1" &&
        process.env.DCSMCRAFT_LAUNCHER_TEST_CATALOG
        ? process.env.DCSMCRAFT_LAUNCHER_TEST_CATALOG
        : path.join(__dirname, "catalog.json"),
      "utf8",
    ),
  );
  library = new Library(dataRoot, {
    bundled,
    notify,
    runtimeRoot: exeDir,
    executable: process.execPath,
    extract,
    local: process.env.DCSMCRAFT_LAUNCHER_TESTING === "1",
    fetchImpl:
      process.env.DCSMCRAFT_LAUNCHER_TESTING === "1" &&
      process.env.DCSMCRAFT_LAUNCHER_FIXTURE
        ? async (url, options) => {
            const u = new URL(url),
              target = new URL(process.env.DCSMCRAFT_LAUNCHER_FIXTURE);
            target.pathname =
              u.hostname === "api.github.com" ? "/releases" : u.pathname;
            target.search = u.search;
            return fetch(target, options);
          }
        : releaseFetch,
  });
  await library.init();
  handler("state", () => ({
    ...library.snapshot(),
    launcherVersion: APP_VERSION,
  }));
  handler("refresh", () => library.refresh());
  handler("create", (tag, name) => library.create(tag, name));
  handler("select", (id) => library.select(id));
  handler("install", (id) => library.install(id));
  handler("play", (id) => library.launch(id));
  handler("control", (id, action) => library.control(id, action));
  handler("remove", (id) => library.remove(id));
  handler("settings", (settings) => library.settings(settings));
  handler("folder", async (id, kind) => {
    const base = library.installDir(id);
    library.get(id);
    const dir =
      kind === "worlds" ? path.join(base, "worlds") : path.join(base, "game");
    await fs.mkdir(dir, { recursive: true });
    return shell.openPath(dir);
  });
  handler("library-folder", () => shell.openPath(dataRoot));
  handler("external", (url) => {
    if (!trustedURL(url))
      throw Error("This link is outside the official repository.");
    return shell.openExternal(url);
  });
  handler("quit", () => window.close());
  window.on("close", (event) => {
    if (closing || !library.active) return;
    event.preventDefault();
    dialog
      .showMessageBox(window, {
        type: "question",
        title: "Download in progress",
        message: "A game version is still downloading.",
        buttons: ["Continue Downloading", "Cancel Download and Quit"],
        defaultId: 0,
        cancelId: 0,
      })
      .then((r) => {
        if (r.response === 1) {
          for (const t of library.tasks.values()) t.cancel();
          closing = true;
          window.close();
        }
      });
  });
  await window.loadURL("dcsmcraft-library://app/index.html");
  if (library.state.checkOnStartup) library.refresh().catch(() => {});
}
app.on("second-instance", () => {
  if (window) {
    if (window.isMinimized()) window.restore();
    window.focus();
  }
});
if (!app.requestSingleInstanceLock()) app.quit();
else
  app
    .whenReady()
    .then(start)
    .catch((e) => {
      dialog.showErrorBox(
        gameMode ? "DCSMCRAFT" : "DCSMCRAFT Launcher",
        e.message,
      );
      app.exit(1);
    });
app.on("window-all-closed", () => app.quit());
