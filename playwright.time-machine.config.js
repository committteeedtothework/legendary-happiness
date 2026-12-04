import { defineConfig } from "@playwright/test";
import base from "./playwright.biolizard.config.js";
export default defineConfig({
  ...base,
  testMatch: ["time-machine.spec.js"],
  timeout: 300000,
  use: { ...base.use, hasTouch: true },
  reporter: [
    ["list"],
    [
      "json",
      {
        outputFile:
          process.env.DCSMCRAFT_TIME_REPORT ||
          "artifacts/verification-2.33.0/time-machine/report.json",
      },
    ],
  ],
});
