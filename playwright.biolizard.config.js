import { defineConfig } from "@playwright/test";
import base from "./playwright.config.js";
export default defineConfig({
  ...base,
  testMatch: ["biolizard.spec.js", "biolizard-sfx.spec.js"],
  timeout: 420000,
  use: { ...base.use, trace: "off", actionTimeout: 30000 },
  reporter: [
    ["list"],
    [
      "json",
      { outputFile: "artifacts/verification-2.31.0/browser/report.json" },
    ],
  ],
  webServer: {
    command:
      "node node_modules/vite/bin/vite.js --host 127.0.0.1 --config scripts/vite-end-test.config.mjs",
    url: "http://127.0.0.1:5173",
    reuseExistingServer: false,
    timeout: 30000,
  },
});
