import { describe, expect, it } from "vitest";
import * as entry from "./index";
import { reportedSite, reportedSiteOfUrl, SERVICE_DOMAINS } from "./site";

describe("Reported site of a hostname", () => {
  it.each([
    ["docs.google.com", "docs.google.com"],
    ["mail.google.com", "mail.google.com"],
    ["a.b.docs.google.com", "docs.google.com"],
    ["www.google.com", "google.com"],
    ["google.com", "google.com"],
    ["DOCS.Google.COM.", "docs.google.com"],
    ["outlook.live.com", "outlook.live.com"],
    ["teams.microsoft.com", "teams.microsoft.com"],
    ["music.apple.com", "music.apple.com"],
  ])("Service hostnames keep one label: %s -> %s", (host, expected) => {
    expect(reportedSite(host)).toBe(expected);
  });

  it.each([
    ["www.youtube.com", "youtube.com"],
    ["m.facebook.com", "facebook.com"],
    ["news.bbc.co.uk", "bbc.co.uk"],
    ["docs.google.com.vn", "google.com.vn"],
    ["google.example.com", "example.com"],
    ["192.168.1.10", "192.168.1.10"],
    ["localhost", "localhost"],
    ["bücher.de", "xn--bcher-kva.de"],
  ])("Other hosts stay the registrable domain: %s -> %s", (host, expected) => {
    expect(reportedSite(host)).toBe(expected);
  });

  it("URLs are reduced to the reported site", () => {
    expect(reportedSiteOfUrl("https://docs.google.com/document/d/secret?x=1#h")).toBe("docs.google.com");
    expect(reportedSiteOfUrl("http://www.youtube.com/watch?v=abc")).toBe("youtube.com");
    expect(reportedSiteOfUrl("chrome://extensions")).toBeNull();
    expect(reportedSiteOfUrl("file:///C:/x.html")).toBeNull();
    expect(reportedSiteOfUrl("not a url")).toBeNull();
    expect([...entry.SERVICE_DOMAINS].sort()).toEqual([
      "apple.com",
      "google.com",
      "live.com",
      "microsoft.com",
      "office.com",
      "yahoo.com",
    ]);
    expect(entry.SERVICE_DOMAINS).toBe(SERVICE_DOMAINS);
  });
});
