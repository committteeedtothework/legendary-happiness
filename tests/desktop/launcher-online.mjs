import { _electron } from "playwright";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import assert from "node:assert/strict";
const out = resolve("artifacts/verification-2.35.0/launcher");
mkdirSync(out, { recursive: true });
// Cloud's managed TLS proxy needs its specific test CA SPKI; production retains system TLS validation.
const ca = process.env.DCSMCRAFT_TEST_CA_SPKI;
if (ca && !/^[A-Za-z0-9+/=,]+$/.test(ca))
  throw Error("Invalid test CA SPKI list");
const app = await _electron.launch({
  executablePath: resolve("dist/launcher/linux-unpacked/electron"),
  args: [
    ...(ca ? ["--ignore-certificate-errors-spki-list=" + ca] : []),
    "--no-sandbox",
    "--ozone-platform=headless",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
  env: {
    ...process.env,
    DCSMCRAFT_LAUNCHER_DATA: mkdtempSync(join(tmpdir(), "dcsm-online-")),
  },
  timeout: 30000,
});
try {
  const page = await app.firstWindow(),
    expected = JSON.parse(readFileSync("launcher/catalog.json")).length;
  await page.waitForFunction(
    (n) => document.querySelector("#release-picker").options.length >= n,
    expected,
  );
  const result = await page.evaluate(async () => {
    await dcsmcraftLauncher.refresh();
    const ids = [];
    // Raw historical archives and modern redirecting release assets use distinct paths.
    for (const tag of ["v1.4.1", "v2.34.0"]) {
      const i = await dcsmcraftLauncher.create(tag, "Verified GitHub download");
      await dcsmcraftLauncher.install(i.id);
      ids.push(i.id);
    }
    const s = await dcsmcraftLauncher.state();
    return {
      offline: s.offline,
      versions: s.catalog.length,
      installations: s.installations.filter((x) => ids.includes(x.id)),
    };
  });
  assert.equal(result.offline, false);
  assert.equal(result.installations.length, 2);
  for (const i of result.installations) {
    assert.equal(i.installed, true);
    assert.equal(i.installRecord.verified, true);
  }

  writeFileSync(
    out + "/online-github.json",
    JSON.stringify(
      {
        ...result,
        livePublicGitHubAPI: true,
        liveArchiveDownloadedAndVerified: true,
        cloudProxyTestCATrust: !!ca,
        productionTLSValidationUnmodified: true,
      },
      null,
      2,
    ),
  );
  console.log(
    "Live GitHub release refresh and archive checksum installation passed",
  );
} finally {
  await app.close();
}
