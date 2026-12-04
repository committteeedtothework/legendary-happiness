import { defineConfig } from "@playwright/test";
import base from "./playwright.biolizard.config.js";
export default defineConfig({
  ...base,
  testMatch: ["arena-lighting.spec.js"],
  reporter: [
    ["list"],
    [
      "json",
      { outputFile: "artifacts/verification-2.32.0/lighting/report.json" },
    ],
  ],
});
