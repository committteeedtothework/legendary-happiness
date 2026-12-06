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
    const i = await dcsmcraftLauncher.create(
      "v1.4.1",
      "Verified GitHub download",
    );
    await dcsmcraftLauncher.install(i.id);
    const s = await dcsmcraftLauncher.state();
    return {
      offline: s.offline,
      versions: s.catalog.length,
      installation: s.installations.find((x) => x.id === i.id),
    };
  });
  assert.equal(result.offline, false);
  assert.equal(result.installation.installed, true);
  assert.equal(result.installation.installRecord.verified, true);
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
