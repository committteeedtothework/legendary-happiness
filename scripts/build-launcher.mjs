import {
  readFile,
  writeFile,
  mkdir,
  copyFile,
  rm,
  readdir,
  link,
  chmod,
  rename,
} from "node:fs/promises";
import { existsSync } from "node:fs";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import { createPackage } from "@electron/asar";
import { build } from "esbuild";
const appDir = resolve(".desktop-cache/launcher-app");
await rm(appDir, { recursive: true, force: true });
await mkdir(appDir, { recursive: true });
await build({
  entryPoints: ["launcher/main.cjs"],
  outfile: join(appDir, "main.cjs"),
  platform: "node",
  format: "cjs",
  bundle: true,
  external: ["electron", "original-fs"],
  minify: false,
});
for (const f of [
  "preload.cjs",
  "game-preload.cjs",
  "package.json",
  "index.html",
  "style.css",
  "renderer.js",
  "catalog.json",
])
  await copyFile("launcher/" + f, join(appDir, f));
await copyFile("public/dcsm-pixel.woff", join(appDir, "pixel.woff"));
await copyFile("launcher/icon.png", join(appDir, "icon.png"));
if (existsSync("launcher/hero.png"))
  await copyFile("launcher/hero.png", join(appDir, "hero.png"));
await copyFile("THIRD_PARTY.md", join(appDir, "THIRD_PARTY.md"));
const asar = resolve(".desktop-cache/dcsmcraft-launcher.asar");
await rm(asar, { force: true });
await createPackage(appDir, asar);
async function linkTree(a, b) {
  await mkdir(b, { recursive: true });
  for (const e of await readdir(a, { withFileTypes: true })) {
    const x = join(a, e.name),
      y = join(b, e.name);
    if (e.isDirectory()) await linkTree(x, y);
    else {
      try {
        await link(x, y);
      } catch {
        await copyFile(x, y);
      }
    }
  }
}
const platforms = process.argv.includes("--app-only")
  ? []
  : process.argv.includes("--linux-only")
    ? ["linux-x64"]
    : ["linux-x64", "win32-x64"];
for (const p of platforms) {
  const folder =
      p === "win32-x64" ? "electron-win32-x64" : "electron-linux-x64",
    runtime = resolve(".desktop-cache/electron", folder),
    out = resolve(
      "dist/launcher",
      p === "win32-x64" ? "win-unpacked" : "linux-unpacked",
    );
  if (!existsSync(runtime))
    throw Error("Build the game runtime first: missing " + runtime);
  await rm(out, { recursive: true, force: true });
  await linkTree(runtime, out);
  await rm(join(out, "resources/default_app.asar"), { force: true });
  await link(asar, join(out, "resources/app.asar"));
  if (p === "win32-x64")
    await rename(
      join(out, "electron.exe"),
      join(out, "DCSMCRAFT Launcher.exe"),
    );
  else await chmod(join(out, "electron"), 0o755);
  console.log("Launcher runtime:", out);
}
await mkdir("dist/launcher", { recursive: true });
await writeFile(
  "dist/launcher/build.json",
  JSON.stringify(
    {
      version: "1.0.0",
      gameVersion: JSON.parse(await readFile("package.json")).version,
      asarSHA256: createHash("sha256")
        .update(await readFile(asar))
        .digest("hex"),
      versions: JSON.parse(await readFile("launcher/catalog.json")).length,
      platforms,
    },
    null,
    2,
  ) + "\n",
);
