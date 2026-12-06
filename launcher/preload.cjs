const { contextBridge, ipcRenderer } = require("electron");
const calls = [
  "state",
  "refresh",
  "create",
  "select",
  "install",
  "play",
  "control",
  "remove",
  "settings",
  "folder",
  "library-folder",
  "external",
  "quit",
];
const api = {};
for (const k of calls)
  api[k] = (...args) => ipcRenderer.invoke("library:" + k, ...args);
api.onEvent = (fn) => {
  const listener = (_e, event) => fn(event);
  ipcRenderer.on("library:event", listener);
  return () => ipcRenderer.removeListener("library:event", listener);
};
contextBridge.exposeInMainWorld("dcsmcraftLauncher", Object.freeze(api));
