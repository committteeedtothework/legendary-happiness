import { defineConfig } from "@playwright/test";
import base from "./playwright.config.js";

const results = process.env.DCSMCRAFT_TEST_ARTIFACTS || "test-results/social";
export default defineConfig({
  ...base,
  testMatch: ["social-worlds.spec.js"],
  timeout: 360000,
  reporter: [
    ["list"],
    ["json", { outputFile: results + "/browser-report.json" }],
  ],
  use: {
    ...base.use,
    viewport: { width: 820, height: 560 },
    trace: "off",
    actionTimeout: 60000,
  },
  webServer: {
    ...base.webServer,
    command:
      'node -e \'import("./scripts/build-local-game.mjs").then(({buildLocalGame}) => buildLocalGame("dist/social-test", {mobile:false}))\' && node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 5173 --strictPort --outDir dist/social-test',
    timeout: 120000,
    reuseExistingServer: false,
  },
});
