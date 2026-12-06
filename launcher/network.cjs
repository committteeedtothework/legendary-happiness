const fs = require("node:fs/promises");
const { createReadStream } = require("node:fs");
const { createHash } = require("node:crypto");
const { trustedURL } = require("./catalog.cjs");
async function request(
  url,
  { headers = {}, signal, local = false, fetchImpl = fetch } = {},
) {
  let next = url;
  for (let n = 0; n < 9; n++) {
    if (!trustedURL(next, { cdn: n > 0, local }))
      throw Error(
        "The download address is outside the official game repository.",
      );
    const r = await fetchImpl(next, {
      headers: { "User-Agent": "DCSMCRAFT-Launcher/1.0", ...headers },
      signal,
      redirect: "manual",
    });
    if ([301, 302, 303, 307, 308].includes(r.status)) {
      await r.body?.cancel();
      const target = r.headers.get("location");
      if (!target) throw Error("The download redirect is missing.");
      next = new URL(target, next).href;
      continue;
    }
    return r;
  }
  throw Error("The download redirected too many times.");
}
async function readJSON(url, options = {}) {
  const r = await request(url, options);
  if (!r.ok) {
    await r.body?.cancel();
    throw Error(
      r.status === 403
        ? "GitHub is temporarily limiting update checks. Your installed versions remain available."
        : `GitHub returned ${r.status}. Try again shortly.`,
    );
  }
  const bytes = await r.arrayBuffer();
  if (bytes.byteLength > 12 * 1024 * 1024)
    throw Error("The version list is too large.");
  return {
    value: JSON.parse(Buffer.from(bytes).toString()),
    headers: r.headers,
  };
}
async function shaFile(file) {
  const h = createHash("sha256");
  for await (const b of createReadStream(file)) h.update(b);
  return h.digest("hex");
}
class DownloadTask {
  constructor(
    plan,
    file,
    {
      notify = () => {},
      local = false,
      fetchImpl = fetch,
      maxBytes = 2 * 1024 ** 3,
    } = {},
  ) {
    Object.assign(this, {
      plan,
      file,
      notify,
      local,
      fetchImpl,
      maxBytes,
      state: "idle",
      downloaded: 0,
      total: plan.size || null,
      paused: false,
      cancelled: false,
    });
  }
  emit(state, extra = {}) {
    this.state = state;
    this.notify({
      state,
      downloaded: this.downloaded,
      total: this.total,
      ...extra,
    });
  }
  pause() {
    if (this.state !== "downloading") return;
    this.paused = true;
    this.controller?.abort();
  }
  resume() {
    if (!this.paused) return;
    this.paused = false;
    this.resumeWait?.();
  }
  cancel() {
    this.cancelled = true;
    this.paused = false;
    this.controller?.abort();
    this.resumeWait?.();
  }
  async run() {
    await fs.mkdir(require("node:path").dirname(this.file), {
      recursive: true,
    });
    const part = this.file + ".part";
    const cached = await fs.stat(this.file).catch(() => null);
    if (
      cached &&
      this.plan.sha256 &&
      (!this.plan.size || cached.size === this.plan.size)
    ) {
      this.emit("verifying");
      const digest = await shaFile(this.file);
      if (digest === this.plan.sha256) {
        this.downloaded = cached.size;
        this.total = cached.size;
        this.emit("downloaded", { sha256: digest });
        return {
          file: this.file,
          sha256: digest,
          bytes: cached.size,
          verified: true,
        };
      }
    }
    try {
      for (;;) {
        if (this.cancelled) throw Error("Download cancelled.");
        let offset = (await fs.stat(part).catch(() => null))?.size || 0;
        this.downloaded = offset;
        this.controller = new AbortController();
        let timeout = setTimeout(
          () => this.controller.abort(new Error("The download timed out.")),
          45000,
        );
        let handle;
        try {
          const response = await request(this.plan.url, {
            headers: offset ? { Range: `bytes=${offset}-` } : {},
            signal: this.controller.signal,
            local: this.local,
            fetchImpl: this.fetchImpl,
          });
          if (
            response.status === 416 &&
            this.plan.size &&
            offset === this.plan.size
          ) {
            await response.body?.cancel();
            break;
          }
          if (!response.ok)
            throw Error(`Download failed (${response.status}). Try again.`);
          if (offset && response.status === 206) {
            const range = response.headers.get("content-range");
            if (!range?.startsWith(`bytes ${offset}-`))
              throw Error(
                "The resumed download does not match its saved position.",
              );
          } else if (offset) {
            offset = 0;
            this.downloaded = 0;
          }
          const length = Number(response.headers.get("content-length")) || 0;
          this.total = this.plan.size || (length ? offset + length : null);
          if (this.total > this.maxBytes)
            throw Error("This download exceeds the supported package size.");
          handle = await fs.open(part, offset ? "a" : "w");
          this.emit("downloading");
          let last = 0;
          for await (const chunk of response.body) {
            clearTimeout(timeout);
            timeout = setTimeout(
              () => this.controller.abort(new Error("The download timed out.")),
              45000,
            );
            if (this.cancelled || this.paused) {
              this.controller.abort();
              throw Error("Download interrupted.");
            }
            await handle.write(chunk);
            this.downloaded += chunk.length;
            if (this.downloaded > this.maxBytes)
              throw Error("This download exceeds the supported package size.");
            if (Date.now() - last > 80) {
              last = Date.now();
              this.emit("downloading");
            }
          }
          await handle.close();
          handle = null;
          if (this.plan.size && this.downloaded !== this.plan.size)
            throw Error(
              "The downloaded file is incomplete. Retry to continue.",
            );
          break;
        } catch (e) {
          if (this.cancelled) throw Error("Download cancelled.");
          if (!this.paused) throw e;
          this.emit("paused");
          await new Promise((resolve) => (this.resumeWait = resolve));
        } finally {
          clearTimeout(timeout);
          await handle?.close().catch(() => {});
          this.resumeWait = null;
        }
      }
      this.emit("verifying");
      const digest = await shaFile(part);
      if (this.plan.sha256 && digest !== this.plan.sha256) {
        await fs.rm(part, { force: true });
        throw Error(
          "The download failed its checksum check. Retry to download a fresh copy.",
        );
      }
      if (this.cancelled) throw Error("Download cancelled.");
      await fs.rename(part, this.file);
      this.emit("downloaded", { sha256: digest });
      return {
        file: this.file,
        sha256: digest,
        bytes: this.downloaded,
        verified: !!this.plan.sha256,
      };
    } catch (e) {
      if (this.cancelled) await fs.rm(part, { force: true });
      this.emit(this.cancelled ? "cancelled" : "error", { error: e.message });
      throw e;
    }
  }
}
module.exports = { request, readJSON, shaFile, DownloadTask };
