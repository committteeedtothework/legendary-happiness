const REPOSITORY = "committteeedtothework/legendary-happiness";
const RELEASES_URL = `https://api.github.com/repos/${REPOSITORY}/releases`;
const VERSION = /^v?\d+\.\d+\.\d+(?:-[a-z0-9.-]+)?$/i;
function compareVersions(a, b) {
  const split = (value) => String(value).replace(/^v/, "").split("-");
  const [ac, ...ap] = split(a),
    [bc, ...bp] = split(b);
  const A = ac.split(".").map(Number),
    B = bc.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (A[i] !== B[i]) return A[i] - B[i];
  if (!ap.length || !bp.length) return Number(!ap.length) - Number(!bp.length);
  const x = ap.join("-").split("."),
    y = bp.join("-").split(".");
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    if (x[i] === undefined || y[i] === undefined) return x.length - y.length;
    if (x[i] === y[i]) continue;
    const nx = /^\d+$/.test(x[i]),
      ny = /^\d+$/.test(y[i]);
    return nx && ny
      ? Number(x[i]) - Number(y[i])
      : nx !== ny
        ? nx
          ? -1
          : 1
        : x[i].localeCompare(y[i]);
  }
  return 0;
}
function trustedURL(input, { cdn = false, local = false } = {}) {
  try {
    const u = new URL(input);
    if (
      local &&
      ["127.0.0.1", "localhost"].includes(u.hostname) &&
      u.protocol === "http:"
    )
      return true;
    if (u.protocol !== "https:" || u.username || u.password || u.port)
      return false;
    if (
      cdn &&
      [
        "release-assets.githubusercontent.com",
        "objects.githubusercontent.com",
        "github-releases.githubusercontent.com",
      ].includes(u.hostname)
    )
      return true;
    const prefix = "/" + REPOSITORY + "/";
    if (u.hostname === "github.com") return u.pathname.startsWith(prefix);
    if (u.hostname === "raw.githubusercontent.com")
      return u.pathname.startsWith(prefix);
    if (u.hostname === "media.githubusercontent.com")
      return u.pathname.startsWith("/media" + prefix);
    if (u.hostname === "api.github.com")
      return u.pathname.startsWith("/repos" + prefix);
    return false;
  } catch {
    return false;
  }
}
function downloadKind(name) {
  if (/^DCSMCRAFT-[\d.]+-Portable\.exe$/i.test(name)) return "portable";
  if (
    /\.zip$/i.test(name) &&
    /DCSMCRAFT-Browser-|dcsmcraft-build-v/i.test(name)
  )
    return "html-zip";
  if (/DCSMCRAFT-Standalone[^/]*\.html$/i.test(name)) return "html";
  return null;
}
function fromRelease(r) {
  if (r.draft || !VERSION.test(r.tag_name || "")) return null;
  const downloads = [],
    seen = new Set();
  const add = (url, name, size, sha256) => {
    const kind = downloadKind(name);
    if (!kind || !trustedURL(url) || seen.has(url)) return;
    seen.add(url);
    downloads.push({
      url,
      name,
      kind,
      size: Number(size) || null,
      sha256: /^[a-f0-9]{64}$/i.test(sha256 || "")
        ? sha256.toLowerCase()
        : null,
    });
  };
  for (const a of r.assets || [])
    add(
      a.browser_download_url,
      a.name,
      a.size,
      (a.digest || "").replace(/^sha256:/, ""),
    );
  for (const match of String(r.body || "").matchAll(
    /\]\((https:\/\/[^\s)]+)\)/g,
  )) {
    const u = match[1];
    add(u, decodeURIComponent(new URL(u).pathname.split("/").at(-1)));
  }
  downloads.sort(
    (a, b) =>
      ["portable", "html-zip", "html"].indexOf(a.kind) -
      ["portable", "html-zip", "html"].indexOf(b.kind),
  );
  return {
    tag: r.tag_name.startsWith("v") ? r.tag_name : "v" + r.tag_name,
    version: r.tag_name.replace(/^v/, ""),
    name: r.name || "DCSMCRAFT " + r.tag_name.replace(/^v/, ""),
    publishedAt: r.published_at || null,
    notes: String(r.body || ""),
    prerelease: !!r.prerelease,
    url: `https://github.com/${REPOSITORY}/releases/tag/${encodeURIComponent(r.tag_name)}`,
    downloads,
  };
}
function mergeCatalog(releases, bundled = []) {
  const items = new Map(bundled.map((r) => [r.tag, r]));
  for (const raw of releases) {
    const r = fromRelease(raw);
    if (!r) continue;
    const previous = items.get(r.tag);
    if (previous)
      for (const p of r.downloads) {
        const old = previous.downloads?.find((x) => x.url === p.url);
        if (!p.sha256 && old?.sha256) p.sha256 = old.sha256;
        if (!p.size && old?.size) p.size = old.size;
      }
    items.set(r.tag, r);
  }
  return [...items.values()].sort(
    (a, b) => -compareVersions(a.version, b.version),
  );
}
function chooseDownload(release, platform = process.platform) {
  const plans = release.downloads || [];
  return (
    (platform === "win32" ? plans.find((p) => p.kind === "portable") : null) ||
    plans.find((p) => p.kind === "html-zip") ||
    plans.find((p) => p.kind === "html") ||
    null
  );
}
module.exports = {
  REPOSITORY,
  RELEASES_URL,
  VERSION,
  compareVersions,
  trustedURL,
  downloadKind,
  fromRelease,
  mergeCatalog,
  chooseDownload,
};
