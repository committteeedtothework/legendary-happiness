import { defineConfig } from "@playwright/test";
import base from "./playwright.biolizard.config.js";
export default defineConfig({
  ...base,
  testMatch: ["eras.spec.js"],
  timeout: 300000,
  reporter: [
    ["list"],
    ["json", { outputFile: "artifacts/verification-2.34.0/eras/report.json" }],
  ],
});
