import { CATEGORIES, PairResponse, RulesResponse } from "@fg/shared";
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { E2E_PAIR_IP } from "../../fixtures/pairing.ts";
import { NOAH } from "../../fixtures/scenario.ts";
import { stageTest } from "../stage.ts";

const childCard = (page: Page, name: string) =>
  page.getByRole("listitem").filter({ has: page.getByText(name, { exact: true }) });

/**
 * Clicks a server-action submit button and waits for the action's POST to finish. Most actions redirect to the page
 * they were posted from, so the URL alone cannot tell a finished write from one still in flight.
 */
async function submit(page: Page, button: Locator): Promise<void> {
  const posted = page.waitForResponse((r) => r.request().method() === "POST" && new URL(r.url()).pathname.startsWith("/dashboard"));
  await button.click();
  await posted;
}

const rulesFor = (request: APIRequestContext, token: string) =>
  request.get("/api/device/rules", { headers: { Authorization: `Bearer ${token}` } });

async function deviceRules(request: APIRequestContext, token: string): Promise<RulesResponse> {
  const response = await rulesFor(request, token);
  expect(response.status()).toBe(200);
  return RulesResponse.parse(await response.json());
}

/** Pairs a Chrome device to Noah through the dashboard's code, as the extension would, and returns its token. */
async function pairNoah(page: Page, request: APIRequestContext): Promise<string> {
  await page.goto("/dashboard/children");
  const noah = childCard(page, "Noah");
  await submit(page, noah.getByRole("button", { name: "Pair a device" }));
  await expect(noah).toContainText("Valid until");
  const code = (await noah.locator("strong").textContent())?.trim() ?? "";
  const response = await request.post("/api/device/pair", {
    headers: { "Content-Type": "application/json", "X-Forwarded-For": E2E_PAIR_IP },
    data: { code, browser: "chrome", os: "Windows" },
  });
  expect(response.status()).toBe(200);
  return PairResponse.parse(await response.json()).deviceToken;
}

const test = stageTest("onboarded");
const also = (scenario: string) => test.info().annotations.push({ type: "also covers", description: scenario });

test.describe("more parent write flows on the onboarded family", () => {
  // Noah's paired device gives the token the rule checks use; the last test removes it.
  test.describe.configure({ mode: "serial" });
  let deviceToken = "";
  const rulesPage = `/dashboard/children/${NOAH}/rules`;
  const ruleItems = (page: Page) => page.getByRole("listitem").filter({ has: page.getByRole("button", { name: "Remove" }) });

  test("Rename updates only the name", async ({ page, shot }) => {
    await page.goto("/dashboard/children");
    await page.getByRole("textbox", { name: "Child's name" }).fill("Zoe");
    await submit(page, page.getByRole("button", { name: "Add child" }));
    await expect(childCard(page, "Zoe")).toHaveCount(1);

    const card = childCard(page, "Zoe");
    await card.getByRole("textbox", { name: "New name" }).fill("  Zoey ");
    await submit(page, card.getByRole("button", { name: "Rename" }));
    await expect(page).toHaveURL(/\/dashboard\/children$/);

    await page.reload();
    await expect(childCard(page, "Zoey")).toHaveCount(1);
    await expect(childCard(page, "Zoe")).toHaveCount(0);
    await expect(childCard(page, "Zoey").getByRole("textbox", { name: "New name" })).toHaveValue("Zoey");
    await expect(childCard(page, "Noah")).toHaveCount(1);
    await shot("child-renamed");
  });

  test("Confirm deletes", async ({ page, shot }) => {
    also("Delete link leads to confirmation, no direct delete");
    also("Confirm view names the child");
    also("Cancel is a plain link");
    await page.goto("/dashboard/children");
    const confirm = page.getByRole("button", { name: "Confirm delete" });
    await expect(confirm).toHaveCount(0);

    await childCard(page, "Zoey").getByRole("link", { name: "Delete" }).click();
    await expect(page).toHaveURL(/\?confirmDelete=/);
    await expect(page.getByText("Delete Zoey? This also deletes its devices and usage history.")).toBeVisible();
    await expect(confirm).toHaveCount(1);
    await shot("child-delete-confirm");

    await page.getByRole("link", { name: "Cancel" }).click();
    await expect(page).toHaveURL(/\/dashboard\/children$/);
    await expect(confirm).toHaveCount(0);
    await expect(childCard(page, "Zoey")).toHaveCount(1);

    await childCard(page, "Zoey").getByRole("link", { name: "Delete" }).click();
    await submit(page, confirm);
    await expect(page).toHaveURL(/\/dashboard\/children$/);
    await page.reload();
    await expect(childCard(page, "Zoey")).toHaveCount(0);
    await expect(childCard(page, "Noah")).toHaveCount(1);
    await shot("child-deleted");
  });

  test("Add a category rule", async ({ page, request, shot }) => {
    also("Category expands from the seed");
    deviceToken = await pairNoah(page, request);
    const before = await deviceRules(request, deviceToken);
    expect(before.domains).toEqual([]);

    await page.goto(rulesPage);
    await page.getByRole("combobox", { name: "Category to block" }).selectOption("games");
    await submit(page, page.getByRole("button", { name: "Block category" }));
    await expect(page).toHaveURL(new RegExp(`${rulesPage}$`));

    await page.reload();
    await expect(ruleItems(page)).toHaveCount(1);
    await expect(ruleItems(page).getByText("category", { exact: true })).toBeVisible();
    await expect(ruleItems(page).getByText("games", { exact: true })).toBeVisible();
    await shot("category-rule-added");

    const after = await deviceRules(request, deviceToken);
    expect(after.domains).toContain("roblox.com");
    expect(after.domains).not.toContain("youtube.com");
    expect(after.rulesVersion).toBeGreaterThan(before.rulesVersion);
  });

  test("Remove a rule", async ({ page, request, shot }) => {
    expect(deviceToken).not.toBe("");
    const before = await deviceRules(request, deviceToken);
    await page.goto(rulesPage);
    await submit(page, ruleItems(page).getByRole("button", { name: "Remove" }));
    await expect(page).toHaveURL(new RegExp(`${rulesPage}$`));

    await page.reload();
    await expect(ruleItems(page)).toHaveCount(0);
    await expect(page.getByText("No sites blocked")).toBeVisible();
    await shot("rule-removed");

    const after = await deviceRules(request, deviceToken);
    expect(after.domains).toEqual([]);
    expect(after.rulesVersion).toBeGreaterThan(before.rulesVersion);
  });

  test("Valid window saved and empty clears", async ({ page, request, shot }) => {
    also("Hours returned and null when unset");
    expect(deviceToken).not.toBe("");
    expect((await deviceRules(request, deviceToken)).allowedHours).toBeNull();

    await page.goto(rulesPage);
    const start = page.getByLabel("Start", { exact: true });
    const end = page.getByLabel("End", { exact: true });
    await start.fill("07:00");
    await end.fill("21:30");
    await submit(page, page.getByRole("button", { name: "Save allowed hours" }));
    await expect(page).toHaveURL(new RegExp(`${rulesPage}$`));

    await page.reload();
    await expect(start).toHaveValue("07:00");
    await expect(end).toHaveValue("21:30");
    await shot("allowed-hours-set");
    expect((await deviceRules(request, deviceToken)).allowedHours).toEqual({ start: "07:00", end: "21:30" });

    await start.fill("");
    await end.fill("");
    await submit(page, page.getByRole("button", { name: "Save allowed hours" }));
    await expect(page).toHaveURL(new RegExp(`${rulesPage}$`));
    await page.reload();
    await expect(start).toHaveValue("");
    await expect(end).toHaveValue("");
    await expect(page.getByText("Allowed hours could not be saved", { exact: false })).toHaveCount(0);
    await expect(page.getByText("Enter a start and an end time", { exact: false })).toHaveCount(0);
    expect((await deviceRules(request, deviceToken)).allowedHours).toBeNull();
  });

  test("Save categories", async ({ page, shot }) => {
    also("Current settings shown");
    const homework = `/dashboard/children/${NOAH}/homework`;
    await page.goto(homework);
    await expect(page.getByRole("heading", { name: "Homework for Noah", level: 1 })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: "education", exact: true })).toBeChecked();

    const chosen = new Set(["education", "productivity"]);
    for (const category of CATEGORIES) {
      await page.getByRole("checkbox", { name: category, exact: true }).setChecked(chosen.has(category));
    }
    await submit(page, page.getByRole("button", { name: "Save categories" }));
    await expect(page).toHaveURL(new RegExp(`${homework}$`));

    await page.reload();
    for (const category of CATEGORIES) {
      const box = page.getByRole("checkbox", { name: category, exact: true });
      await (chosen.has(category) ? expect(box).toBeChecked() : expect(box).not.toBeChecked());
    }
    await shot("homework-categories-saved");
  });

  test("Add domain normalizes", async ({ page, shot }) => {
    const homework = `/dashboard/children/${NOAH}/homework`;
    await page.goto(homework);
    await expect(page.getByText("No extra sites")).toBeVisible();
    await page.getByRole("textbox", { name: "Homework site" }).fill(" https://www.Khanacademy.org/x ");
    await submit(page, page.getByRole("button", { name: "Add site" }));
    await expect(page).toHaveURL(new RegExp(`${homework}$`));

    await page.reload();
    await expect(page.getByText("khanacademy.org", { exact: true })).toBeVisible();
    await expect(page.getByText("No extra sites")).toHaveCount(0);
    await shot("homework-site-added");
  });

  test("Remove domain", async ({ page, shot }) => {
    const homework = `/dashboard/children/${NOAH}/homework`;
    await page.goto(homework);
    await submit(page, page.locator("form").filter({ hasText: "khanacademy.org" }).getByRole("button", { name: "Remove" }));
    await expect(page).toHaveURL(new RegExp(`${homework}$`));

    await page.reload();
    await expect(page.getByText("khanacademy.org", { exact: true })).toHaveCount(0);
    await expect(page.getByText("No extra sites")).toBeVisible();
    await expect(page.getByRole("checkbox", { name: "productivity", exact: true })).toBeChecked();
    await shot("homework-site-removed");
  });

  test("Actions confirm the change", async ({ page, request, shot }) => {
    also("Checked site pre-selects its current category");
    also("Changed site offers reset to built-in");
    also("Confirmation messages");
    also("Save normalises the domain and upserts");
    expect(deviceToken).not.toBe("");
    await page.goto("/dashboard/categories");
    await page.getByLabel("Check a website").fill("https://www.VnExpress.net/a");
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard\/categories\?domain=/);

    const checked = page.getByRole("region", { name: "Category of vnexpress.net" });
    await expect(checked).toContainText("vnexpress.net is in News (built-in)");
    const move = checked.getByLabel("Move to");
    await expect(move).toHaveValue("news");
    await move.selectOption("education");
    await submit(page, checked.getByRole("button", { name: "Change category" }));
    await expect(page).toHaveURL(/\/dashboard\/categories\?domain=vnexpress\.net&from=news&to=education$/);
    await expect(page.getByRole("status")).toHaveText("vnexpress.net: News → Education");

    await page.goto("/dashboard/categories?domain=vnexpress.net");
    await expect(checked).toContainText("vnexpress.net is in Education (your change)");
    await expect(checked).toContainText("Built-in: News");
    const row = page.getByRole("row").filter({ has: page.getByRole("cell", { name: "vnexpress.net", exact: true }) });
    await expect(row).toContainText("Your change");
    await shot("category-changed");

    expect((await deviceRules(request, deviceToken)).categoryOverrides["vnexpress.net"]).toBe("education");
  });

  test("Remove an override", async ({ page, request, shot }) => {
    expect(deviceToken).not.toBe("");
    await page.goto("/dashboard/categories?domain=vnexpress.net");
    await submit(page, page.getByRole("button", { name: "Reset vnexpress.net to built-in (News)" }));
    await expect(page).toHaveURL(/\/dashboard\/categories\?domain=vnexpress\.net&reset=news$/);
    await expect(page.getByRole("status")).toHaveText("vnexpress.net is back to News");

    await page.goto("/dashboard/categories?domain=vnexpress.net");
    await expect(page.getByRole("region", { name: "Category of vnexpress.net" })).toContainText("vnexpress.net is in News (built-in)");
    await expect(page.getByRole("button", { name: /^Reset / })).toHaveCount(0);
    await shot("category-reset");

    expect((await deviceRules(request, deviceToken)).categoryOverrides).not.toHaveProperty("vnexpress.net");
  });

  // Known bug: saveDigestSettings and saveWeeklyReportSetting send an UPDATE on families without a WHERE clause, which
  // Supabase's pg_safeupdate rejects ("UPDATE requires a WHERE clause"), so the page shows ?error=failed. Remove
  // test.fail once the settings save filters by family.
  const SAFEUPDATE_BUG = "settings save is an UPDATE without WHERE, rejected by pg_safeupdate";

  test.describe("digest", () => {
    test("Valid save", async ({ page, shot }) => {
      test.fail(true, SAFEUPDATE_BUG);
      await page.goto("/dashboard/settings");
      const digest = page.locator("form").filter({ hasText: "E-mail digest" });
      await expect(digest.getByRole("radio", { name: "Daily" })).toBeChecked();
      await digest.getByRole("radio", { name: "Weekly (Monday)" }).check();
      await digest.getByLabel("Send at").selectOption("6");
      await submit(page, digest.getByRole("button", { name: "Save" }));
      await expect(page).toHaveURL(/\/dashboard\/settings\?saved=1$/);
      await expect(digest.getByRole("status")).toHaveText("Saved");

      await page.goto("/dashboard/settings");
      await expect(digest.getByRole("radio", { name: "Weekly (Monday)" })).toBeChecked();
      await expect(digest.getByLabel("Send at")).toHaveValue("6");
      await shot("digest-saved");
    });
  });

  test.describe("weekly report", () => {
    test("Valid save", async ({ page, shot }) => {
      test.fail(true, SAFEUPDATE_BUG);
      also("Form rendering");
      await page.goto("/dashboard/settings");
      const report = page.locator("form").filter({ has: page.getByRole("checkbox", { name: "Weekly report" }) });
      const box = report.getByRole("checkbox", { name: "Weekly report" });
      await expect(box).toBeChecked();

      await box.uncheck();
      await submit(page, report.getByRole("button", { name: "Save" }));
      await expect(page).toHaveURL(/\/dashboard\/settings\?saved=1$/);
      await page.goto("/dashboard/settings");
      await expect(box).not.toBeChecked();
      await shot("weekly-report-off");

      await box.check();
      await submit(page, report.getByRole("button", { name: "Save" }));
      await expect(page).toHaveURL(/\/dashboard\/settings\?saved=1$/);
      await page.goto("/dashboard/settings");
      await expect(box).toBeChecked();
    });
  });

  test("Confirm removes", async ({ page, request, shot }) => {
    also("Remove confirmation names device and child");
    also("Cancel deletes nothing");
    also("Token no longer matches");
    expect(deviceToken).not.toBe("");
    await page.goto("/dashboard/devices");
    const section = page.locator("section").filter({ has: page.getByRole("heading", { name: "Noah", exact: true }) });
    await expect(section.getByText("Chrome on Windows", { exact: true })).toBeVisible();
    const dialog = page.getByRole("alertdialog");

    await section.getByRole("link", { name: "Remove" }).click();
    await expect(page).toHaveURL(/\/dashboard\/devices\?remove=/);
    await expect(dialog).toContainText("Remove Chrome on Windows from Noah?");
    await expect(dialog).toContainText("cannot be undone");
    await shot("device-remove-confirm");

    await dialog.getByRole("link", { name: "Cancel" }).click();
    await expect(page).toHaveURL(/\/dashboard\/devices$/);
    await expect(dialog).toHaveCount(0);
    await expect(section.getByText("Chrome on Windows", { exact: true })).toBeVisible();
    await deviceRules(request, deviceToken);

    await section.getByRole("link", { name: "Remove" }).click();
    await submit(page, dialog.getByRole("button", { name: "Yes, remove" }));
    await expect(page).toHaveURL(/\/dashboard\/devices$/);
    await page.reload();
    await expect(section.getByText("No devices yet")).toBeVisible();
    await shot("device-removed");

    expect((await rulesFor(request, deviceToken)).status()).toBe(401);
  });
});
