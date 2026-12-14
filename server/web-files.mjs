import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname, resolve } from "node:path";

const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".glb": "model/gltf-binary",
  ".mp3": "audio/mpeg",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".txt": "text/plain; charset=utf-8",
};

export async function serveGame(req, res, { htmlPath, webRoot }) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    res.end();
    return;
  }
  const path = req.url?.split("?")[0];
  const asset =
    webRoot && /^\/(?:assets\/)?[a-z0-9][a-z0-9_.-]*\.[a-z0-9]+$/i.test(path);
  if (path !== "/" && !asset) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const file = webRoot
    ? resolve(webRoot, path === "/" ? "index.html" : path.slice(1))
    : htmlPath;
  const type = types[extname(file)] || (path === "/" ? types[".html"] : null);
  let size;
  try {
    const info = type && (await stat(file));
    if (!info?.isFile()) throw Error();
    size = info.size;
  } catch {
    res.writeHead(path === "/" ? 503 : 404, { "Content-Type": types[".txt"] });
    res.end(path === "/" ? "Game build unavailable." : "Not found");
    return;
  }
  const headers = {
    "Content-Type": type,
    "Content-Length": size,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Cache-Control": /\.[a-f0-9]{12}\.[a-z0-9]+$/i.test(path)
      ? "public, max-age=31536000, immutable"
      : "no-store",
  };
  let code = 200;
  let range;
  if (asset) {
    headers["Accept-Ranges"] = "bytes";
    if (req.headers.range) {
      const bytes = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      let start, end;
      if (bytes && (bytes[1] || bytes[2])) {
        start = bytes[1]
          ? Number(bytes[1])
          : Math.max(0, size - Number(bytes[2]));
        end =
          bytes[1] && bytes[2]
            ? Math.min(size - 1, Number(bytes[2]))
            : size - 1;
      }
      if (
        !Number.isSafeInteger(start) ||
        !Number.isSafeInteger(end) ||
        start > end ||
        end >= size
      ) {
        res.writeHead(416, { "Content-Range": `bytes */${size}` });
        res.end();
        return;
      }
      code = 206;
      range = { start, end };
      headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
      headers["Content-Length"] = end - start + 1;
    }
  }
  res.writeHead(code, headers);
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  const stream = createReadStream(file, range);
  stream.on("error", () => res.destroy());
  res.on("close", () => stream.destroy());
  stream.pipe(res);
}
