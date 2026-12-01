import { describe, expect, it, vi } from "vitest";
import { describeBlock, describeBlockDetail, describeBlockFromStorage } from "./blocked";
import { createController } from "./controller";
import { addUsage, evaluateLimitBlocks, minutesLeft, readLimits, withOtherUsage } from "./limits";
import { syncRules } from "./rules";
import { flushQueue } from "./sender";
import { always, at, createDnr, createGet, createStore, type Reply } from "./test-fakes";

const VIDEOS = "0b6e3c4e-1f0a-4c55-9d1a-2f3b4c5d6e7f";
const NOW = Date.parse("2026-12-01T10:00:00Z");
const DAY = "2026-12-01";

const rulesReply = (extra: Record<string, unknown> = {}): Reply => ({
  status: 200,
  body: {
    rulesVersion: 5,
    domains: [],
    truncated: false,
    limits: [{ category: "games", minutesPerDay: 60 }],
    timezone: "UTC",
    categoryOverrides: { "youtube.com": "entertainment" },
    customCategories: [{ id: VIDEOS, name: "School videos" }],
    customOverrides: { "youtube.com": VIDEOS, "vimeo.com": VIDEOS },
    customLimits: [{ id: VIDEOS, minutesPerDay: 30 }],
    ...extra,
  },
});

describe("custom category limits in the extension", () => {
  it("Usage on a site in a custom category counts under the category id", () => {
    const usage = addUsage(undefined, [{ minuteUtc: "2026-12-01T09:00:00.000Z", domain: "youtube.com", seconds: 60 }], NOW, "UTC", {
      "youtube.com": VIDEOS,
    });
    expect(usage.seconds).toEqual({ [VIDEOS]: 60 });
    expect(usage.domains).toEqual({ "youtube.com": VIDEOS });
  });

  it("A custom limit that is used up blocks every site in the category", () => {
    const blocked = evaluateLimitBlocks({
      limits: [{ category: VIDEOS, minutesPerDay: 30 }],
      usage: { day: DAY, seconds: { [VIDEOS]: 1500 }, domains: { "youtube.com": VIDEOS } },
      otherCustomUsage: { day: DAY, seconds: { [VIDEOS]: 300 } },
      overrides: { "youtube.com": VIDEOS, "vimeo.com": VIDEOS },
      manualDomains: [],
      now: NOW,
      timezone: "UTC",
    });
    expect(blocked).toEqual({ "vimeo.com": VIDEOS, "youtube.com": VIDEOS });
  });

  it("Other devices' custom seconds count, and only for today", () => {
    expect(withOtherUsage({ games: 10 }, { day: DAY, seconds: { games: 5 } }, DAY, { day: DAY, seconds: { [VIDEOS]: 7 } })).toEqual({
      games: 15,
      [VIDEOS]: 7,
    });
    expect(withOtherUsage({}, undefined, DAY, { day: "2026-11-30", seconds: { [VIDEOS]: 7 } })).toEqual({});
  });

  it("Minutes left work for a custom category; unknown keys are ignored", () => {
    expect(minutesLeft([{ category: VIDEOS, minutesPerDay: 30 }], { [VIDEOS]: 1680 }, VIDEOS)).toBe(2);
    expect(readLimits([{ category: VIDEOS, minutesPerDay: 30 }, { category: "music", minutesPerDay: 30 }])).toEqual([
      { category: VIDEOS, minutesPerDay: 30 },
    ]);
  });
});

describe("rules sync with custom categories", () => {
  it("Custom limits, overrides and names are stored and enforced", async () => {
    const fake = createStore({ limitUsage: { day: DAY, seconds: { [VIDEOS]: 1800 }, domains: {} } });
    const { dnr, updates } = createDnr();
    const result = await syncRules({ baseUrl: "https://fg.example", token: "tok-1", store: fake.store, get: createGet(() => rulesReply()).get, dnr, now: NOW });
    expect(result).toEqual({ kind: "ok", rulesVersion: 5 });
    expect(fake.data.get("rulesLimits")).toEqual([
      { category: "games", minutesPerDay: 60 },
      { category: VIDEOS, minutesPerDay: 30 },
    ]);
    expect(fake.data.get("rulesOverrides")).toEqual({ "youtube.com": VIDEOS, "vimeo.com": VIDEOS });
    expect(fake.data.get("rulesCustomNames")).toEqual({ [VIDEOS]: "School videos" });
    expect(fake.data.get("limitBlocked")).toEqual({ "vimeo.com": VIDEOS, "youtube.com": VIDEOS });
    const paths = JSON.stringify(updates.at(-1)?.addRules);
    expect(paths).toContain(`/blocked.html?d=youtube.com&c=${VIDEOS}`);
  });

  it("A response without custom fields clears them", async () => {
    const fake = createStore({ rulesCustomNames: { [VIDEOS]: "Old" } });
    const reply: Reply = { status: 200, body: { rulesVersion: 6, domains: [], truncated: false } };
    await syncRules({ baseUrl: "https://fg.example", token: "tok-1", store: fake.store, get: createGet(() => reply).get, dnr: createDnr().dnr, now: NOW });
    expect(fake.data.get("rulesCustomNames")).toEqual({});
    expect(fake.data.get("rulesLimits")).toEqual([]);
  });

  it("Other custom usage from the rules response is stored, and reset when missing", async () => {
    const fake = createStore();
    const other = { day: DAY, seconds: { games: 60 } };
    await syncRules({
      baseUrl: "https://fg.example",
      token: "tok-1",
      store: fake.store,
      get: createGet(() => rulesReply({ otherUsage: other, otherCustomUsage: { day: DAY, seconds: { [VIDEOS]: 90 } } })).get,
      dnr: createDnr().dnr,
      now: NOW,
    });
    expect(fake.data.get("otherCustomUsage")).toEqual({ day: DAY, seconds: { [VIDEOS]: 90 } });
    await syncRules({ baseUrl: "https://fg.example", token: "tok-1", store: fake.store, get: createGet(() => rulesReply({ otherUsage: other })).get, dnr: createDnr().dnr, now: NOW });
    expect(fake.data.get("otherCustomUsage")).toEqual({ day: DAY, seconds: {} });
  });
});

describe("heartbeat with other custom usage", () => {
  it("The sender returns otherCustomUsage next to otherUsage", async () => {
    const fake = createStore({ queue: [] });
    const body = { rulesVersion: 3, otherUsage: { day: DAY, seconds: {} }, otherCustomUsage: { day: DAY, seconds: { [VIDEOS]: 30 } } };
    const result = await flushQueue({
      now: NOW,
      token: "tok-1",
      baseUrl: "https://fg.example",
      browser: "chrome",
      extensionVersion: "0.4.0",
      currentDomain: null,
      keepAliveOnly: false,
      store: fake.store,
      post: always({ status: 200, body }).post,
    });
    expect(result).toEqual({ kind: "ok", ...body });
  });
});

describe("badge on a custom category", () => {
  it("Shows the minutes left of the custom limit", async () => {
    const fake = createStore({
      deviceToken: "tok-1",
      rulesVersion: 3,
      rulesDomains: [],
      rulesTimezone: "UTC",
      rulesLimits: [{ category: VIDEOS, minutesPerDay: 10 }],
      rulesOverrides: { "youtube.com": VIDEOS },
      limitUsage: { day: "2026-11-17", seconds: { [VIDEOS]: 300 }, domains: {} },
      otherCustomUsage: { day: "2026-11-17", seconds: { [VIDEOS]: 180 } },
    });
    const texts: string[] = [];
    const controller = createController({
      store: fake.store,
      post: always({ status: 200, body: { rulesVersion: 3 } }).post,
      get: createGet(() => "network").get,
      dnr: createDnr().dnr,
      badge: { setBadgeText: vi.fn(async (d: { text: string }) => void texts.push(d.text)), setBadgeBackgroundColor: vi.fn(async () => undefined) },
      baseUrl: "https://fg.example",
      extensionVersion: "0.4.0",
      os: "Windows",
      log: () => undefined,
    });
    await controller.handleEvent({ type: "tab", at: at("10:00:00"), url: "https://www.youtube.com/watch?v=x" });
    // 600 s - 300 local - 180 other = 120 s = 2 min
    expect(texts.at(-1)).toBe("2");
  });
});

describe("block page for a custom category", () => {
  it("Names the custom category from the stored rules", () => {
    const search = `?d=youtube.com&c=${VIDEOS}`;
    expect(describeBlock(search, { [VIDEOS]: "School videos" })).toBe("Daily limit for School videos reached");
    expect(describeBlock(search)).toBe("Daily limit for this category reached");
    expect(describeBlockDetail(search)).toContain("daily limit");
    expect(describeBlock("?d=x.com&c=music", { music: "Music" })).toBe("This site is blocked");
  });

  it("Reads the names from storage and falls back when storage fails", async () => {
    const search = `?d=youtube.com&c=${VIDEOS}`;
    const stored = async () => ({ rulesCustomNames: { [VIDEOS]: "School videos" } });
    expect(await describeBlockFromStorage(search, stored)).toBe("Daily limit for School videos reached");
    expect(await describeBlockFromStorage(search, async () => ({}))).toBe("Daily limit for this category reached");
    expect(await describeBlockFromStorage(search, () => Promise.reject(new Error("no storage")))).toBe(
      "Daily limit for this category reached",
    );
  });
});
