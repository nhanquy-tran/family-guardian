import { chromium, expect, type BrowserContext, type Worker } from "@playwright/test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NOAH } from "../fixtures/scenario.ts";
import { screenshot, stageTest } from "../tests/stage.ts";
import { EXTENSION_DIR } from "./global-setup.ts";

/** Reserved for documentation (RFC 2606), so a missed redirect never reaches a real site's content. */
const BLOCKED = "example.com";
const SHOTS = join("onboarded", "extension");

type DnrGlobal = {
  chrome: { declarativeNetRequest: { getDynamicRules(): Promise<{ condition: { requestDomains?: string[] } }[]> } };
};

const test = stageTest("onboarded");
const also = (scenario: string) => test.info().annotations.push({ type: "also covers", description: scenario });

let context: BrowserContext;
let worker: Worker;
let userDataDir = "";

test.beforeAll(async () => {
  userDataDir = mkdtempSync(join(tmpdir(), "fg-e2e-extension-"));
  // The "chromium" channel is the new headless mode, which loads unpacked extensions. E2E_CHROMIUM_EXECUTABLE points
  // at another copy of the same build where a machine refuses to start the installed one.
  context = await chromium.launchPersistentContext(userDataDir, {
    channel: "chromium",
    executablePath: process.env.E2E_CHROMIUM_EXECUTABLE || undefined,
    headless: true,
    args: [`--disable-extensions-except=${EXTENSION_DIR}`, `--load-extension=${EXTENSION_DIR}`],
  });
  worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
});

test.afterAll(async () => {
  await context?.close();
  if (userDataDir) rmSync(userDataDir, { recursive: true, force: true });
});

test("First pairing", async ({ page, shot }) => {
  also("Status text");
  also("Newer version fetched and applied");
  also("Rule shape");
  const extensionId = new URL(worker.url()).host;

  await page.goto("/dashboard/children");
  const noah = page.getByRole("listitem").filter({ has: page.getByText("Noah", { exact: true }) });
  await noah.getByRole("button", { name: "Pair a device" }).click();
  await expect(noah).toContainText("Valid until");
  const code = (await noah.locator("strong").textContent())?.trim() ?? "";
  expect(code).toMatch(/^[A-Z0-9]{6}$/);

  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await expect(options.locator("#status")).toHaveText("Not connected.");
  await options.getByLabel("Pairing code").fill(code);
  await options.getByRole("button", { name: "Connect" }).click();
  await expect(options.locator("#status")).toHaveText("Connected.");
  await expect(options.getByRole("alert")).toHaveText("");
  await screenshot(options, SHOTS, "extension-paired");

  await page.goto("/dashboard/devices");
  const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Noah", exact: true }) });
  await expect(section.getByText(/^Chrome on /)).toBeVisible();
  await expect(section.getByText("No devices yet")).toHaveCount(0);

  await page.goto(`/dashboard/children/${NOAH}/rules`);
  await page.getByRole("textbox", { name: "Domain to block" }).fill(BLOCKED);
  await page.getByRole("button", { name: "Block domain" }).click();
  await expect(page.getByText(BLOCKED, { exact: true })).toBeVisible();
  await shot("rule-for-extension");

  // The heartbeat alarm fires every minute and fetches the rules once their version changed.
  await expect
    .poll(
      () =>
        worker.evaluate(async () => {
          const { chrome } = globalThis as unknown as DnrGlobal;
          const rules = await chrome.declarativeNetRequest.getDynamicRules();
          return rules.flatMap((r) => r.condition.requestDomains ?? []);
        }),
      { timeout: 180_000, intervals: [2_000] },
    )
    .toContain(BLOCKED);

  const tab = await context.newPage();
  await tab.goto(`https://${BLOCKED}/`);
  await expect(tab).toHaveURL(`chrome-extension://${extensionId}/blocked.html?d=${BLOCKED}`);
  await expect(tab.getByRole("heading", { level: 1 })).toHaveText("This site is blocked");
  await expect(tab.locator("#domain")).toHaveText(BLOCKED);
  await screenshot(tab, SHOTS, "block-page");
});
