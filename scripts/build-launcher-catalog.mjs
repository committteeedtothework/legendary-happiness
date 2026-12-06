import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url),
  { mergeCatalog, trustedURL } = require("../launcher/catalog.cjs");
const args = process.argv.slice(2),
  get = (k) => args[args.indexOf(k) + 1];
let releases;
if (args.includes("--input"))
  releases = JSON.parse(await readFile(get("--input"), "utf8"));
else {
  releases = [];
  for (let n = 1; n <= 10; n++) {
    const r = await fetch(
      "https://api.github.com/repos/committteeedtothework/legendary-happiness/releases?per_page=100&page=" +
        n,
      { headers: { "User-Agent": "DCSMCRAFT-Launcher-Catalog" } },
    );
    if (!r.ok) throw Error("GitHub release list " + r.status);
    const page = await r.json();
    releases.push(...page);
    if (page.length < 100) break;
  }
}
let previous = [];
try {
  previous = JSON.parse(await readFile("launcher/catalog.json", "utf8"));
} catch {}
let catalog = mergeCatalog(releases, previous);
let next = 0;
const failures = [];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (;;) {
      const i = next++;
      if (i >= catalog.length) return;
      const item = catalog[i],
        raw = releases.find((r) => r.tag_name === item.tag);
      const urls = [
        ...(raw?.body || "").matchAll(
          /\]\((https:\/\/[^\s)]+checksums\.json)\)/gi,
        ),
      ].map((x) => x[1]);
      for (const url of [...new Set(urls)]) {
        if (!trustedURL(url)) continue;
        try {
          const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
          if (!r.ok) continue;
          const text = await r.text();
          if (text.length > 1000000)
            throw Error("Checksum manifest is too large");
          const data = JSON.parse(text);
          for (const p of item.downloads) {
            let found =
              data[p.name] ||
              data.files?.[p.name] ||
              (Array.isArray(data.files)
                ? data.files.find((f) => f.name === p.name || f.file === p.name)
                : null);
            if (!found && Array.isArray(data))
              found = data.find((f) => f.name === p.name || f.file === p.name);
            const hash = typeof found === "string" ? found : found?.sha256;
            if (/^[a-f0-9]{64}$/i.test(hash || ""))
              p.sha256 = hash.toLowerCase();
            if (found?.bytes || found?.size)
              p.size = Number(found.bytes || found.size);
          }
        } catch (e) {
          failures.push({ tag: item.tag, message: e.message });
        }
      }
    }
  }),
);
await writeFile(
  "launcher/catalog.json",
  JSON.stringify(catalog, null, 2) + "\n",
);
await writeFile(
  "/tmp/dcsmcraft-235-catalog-build.json",
  JSON.stringify(
    {
      versions: catalog.length,
      downloads: catalog.reduce((n, r) => n + r.downloads.length, 0),
      checksummed: catalog.flatMap((r) => r.downloads).filter((p) => p.sha256)
        .length,
      missing: catalog.filter((r) => !r.downloads.length).map((r) => r.tag),
      checksumReadErrors: failures,
    },
    null,
    2,
  ),
);
console.log(await readFile("/tmp/dcsmcraft-235-catalog-build.json", "utf8"));
