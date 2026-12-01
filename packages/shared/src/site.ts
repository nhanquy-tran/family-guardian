import { registrableDomain } from "./domain";

/** Registrable domains whose hostnames are reported with one label, e.g. docs.google.com (ADR 0005 amendment, #240). */
export const SERVICE_DOMAINS: readonly string[] = ["apple.com", "google.com", "live.com", "microsoft.com", "office.com", "yahoo.com"];

/** Reduces a URL to the site the extension reports, or null for non-web URLs. Never returns path, query or title. */
export function reportedSiteOfUrl(url: string): string | null {
  const registrable = registrableDomain(url);
  if (registrable === null || !SERVICE_DOMAINS.includes(registrable)) return registrable;
  const host = new URL(url).hostname.toLowerCase().replace(/\.$/, "");
  if (!host.endsWith(`.${registrable}`)) return registrable;
  const label = host.slice(0, -registrable.length - 1).split(".").pop();
  return label === undefined || label === "www" ? registrable : `${label}.${registrable}`;
}

export function reportedSite(hostname: string): string | null {
  return reportedSiteOfUrl(`https://${hostname.trim()}/`);
}
