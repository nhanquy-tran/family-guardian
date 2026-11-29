import { defineConfig, devices } from "@playwright/test";
import base from "./playwright.config.ts";

/**
 * The extension smoke test in a real Chromium, kept apart so the dashboard's desktop and mobile projects stay unchanged.
 * Same web server, data and teardown as the main config.
 */
export default defineConfig({
  ...base,
  testDir: "extension",
  // The extension picks up new rules on its one-minute heartbeat.
  timeout: 240_000,
  globalSetup: "./extension/global-setup.ts",
  projects: [{ name: "extension", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } }],
});
