import { execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

export const API_ORIGIN = "http://localhost:3100";
export const EXTENSION_DIR = join(import.meta.dirname, "..", "..", "apps", "extension", ".output", "chrome-mv3");

/** Builds the Chrome extension against the local web server, so every run tests the current code. */
export default function globalSetup(): void {
  execSync("npm run build -w extension", {
    cwd: join(import.meta.dirname, "..", ".."),
    env: { ...process.env, WXT_API_BASE_URL: API_ORIGIN },
    stdio: "inherit",
  });
  if (!existsSync(join(EXTENSION_DIR, "manifest.json"))) throw new Error(`no extension build in ${EXTENSION_DIR}`);
}
