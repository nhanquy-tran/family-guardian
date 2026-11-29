import {
  BlockedAttempt,
  HeartbeatEnvelope,
  OtherUsage as OtherUsageSchema,
  MAX_BLOCKED_ATTEMPTS,
  MAX_HEARTBEAT_ENTRIES,
  UsageEntry,
  type HeartbeatResponse,
  type OtherUsage,
} from "@fg/shared";
import { hashDeviceToken } from "./token";

export interface HeartbeatStore {
  findDevice(tokenHash: string): Promise<{ deviceId: string; rulesVersion: number } | null>;
  upsertUsage(rows: { device_id: string; minute_utc: string; domain: string; seconds: number }[]): Promise<void>;
  insertBlocked(rows: { device_id: string; at: string; domain: string }[]): Promise<void>;
  updateDevice(deviceId: string, patch: { last_seen_at: string; browser: string; extension_version: string; site_access?: boolean }): Promise<void>;
  otherUsage(deviceId: string): Promise<OtherUsage | null>;
}

export type HeartbeatInput = {
  authorization: string | null;
  rawBody: string;
  now: Date;
  store: HeartbeatStore;
  log: (counts: { accepted: number; skipped: number }) => void;
};

export type HeartbeatResult = {
  status: 200 | 400 | 401 | 413 | 500;
  body: (HeartbeatResponse & { otherUsage?: OtherUsage }) | { error: string };
};

type UsageRow = { device_id: string; minute_utc: string; domain: string; seconds: number };

const MINUTE_MS = 60_000;
const MAX_AGE_MS = 7 * 24 * 60 * MINUTE_MS;
const MAX_AHEAD_MS = 5 * MINUTE_MS;
const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;

const fail = (status: 400 | 401 | 413 | 500, error: string): HeartbeatResult => ({ status, body: { error } });

function keepEntry(raw: unknown, nowMinute: number): { minuteUtc: string; domain: string; seconds: number } | null {
  const parsed = UsageEntry.safeParse(raw);
  if (!parsed.success) return null;
  const { minuteUtc, domain, seconds } = parsed.data;
  const ms = Date.parse(minuteUtc);
  if (Number.isNaN(ms) || ms % MINUTE_MS !== 0) return null;
  if (ms < nowMinute - MAX_AGE_MS || ms > nowMinute + MAX_AHEAD_MS) return null;
  if (!DOMAIN.test(domain)) return null;
  return { minuteUtc: new Date(ms).toISOString(), domain, seconds };
}

function keepBlocked(raw: unknown, now: number): { at: string; domain: string } | null {
  const parsed = BlockedAttempt.safeParse(raw);
  if (!parsed.success) return null;
  const ms = Date.parse(parsed.data.at);
  if (Number.isNaN(ms) || ms < now - MAX_AGE_MS || ms > now + MAX_AHEAD_MS) return null;
  if (!DOMAIN.test(parsed.data.domain)) return null;
  return { at: new Date(ms).toISOString(), domain: parsed.data.domain };
}

type Device = { deviceId: string; rulesVersion: number };
type Envelope = ReturnType<typeof HeartbeatEnvelope.parse>;
type BlockedRow = { device_id: string; at: string; domain: string };
type Step<T> = { ok: true; value: T } | { ok: false; result: HeartbeatResult };
const stop = (status: Parameters<typeof fail>[0], error: string): Step<never> => ({ ok: false, result: fail(status, error) });

async function authenticate(authorization: string | null, store: HeartbeatStore): Promise<Step<Device>> {
  const match = /^bearer (\S+)$/i.exec(authorization ?? "");
  if (!match) return stop(401, "unauthorized");
  let device: Device | null;
  try {
    device = await store.findDevice(hashDeviceToken(match[1]));
  } catch {
    return stop(500, "server_error");
  }
  return device ? { ok: true, value: device } : stop(401, "unauthorized");
}

function parseEnvelope(rawBody: string): Step<Envelope> {
  let json: unknown;
  try {
    json = JSON.parse(rawBody);
  } catch {
    return stop(400, "invalid_request");
  }
  const envelope = HeartbeatEnvelope.safeParse(json);
  if (!envelope.success) return stop(400, "invalid_request");
  const blockedCount = envelope.data.blocked?.length ?? 0;
  if (envelope.data.entries.length > MAX_HEARTBEAT_ENTRIES || blockedCount > MAX_BLOCKED_ATTEMPTS) {
    return stop(413, "too_many_entries");
  }
  return { ok: true, value: envelope.data };
}

function collectRows(envelope: Envelope, deviceId: string, now: Date) {
  const nowMinute = Math.floor(now.getTime() / MINUTE_MS) * MINUTE_MS;
  const rows = new Map<string, UsageRow>();
  let skipped = 0;
  for (const raw of envelope.entries) {
    const kept = keepEntry(raw, nowMinute);
    if (!kept) {
      skipped += 1;
      continue;
    }
    rows.set(`${kept.minuteUtc}|${kept.domain}`, {
      device_id: deviceId,
      minute_utc: kept.minuteUtc,
      domain: kept.domain,
      seconds: kept.seconds,
    });
  }

  const blocked = new Map<string, BlockedRow>();
  for (const raw of envelope.blocked ?? []) {
    const kept = keepBlocked(raw, now.getTime());
    if (!kept) {
      skipped += 1;
      continue;
    }
    blocked.set(`${kept.at}|${kept.domain}`, { device_id: deviceId, ...kept });
  }
  return { rows, blocked, skipped };
}

async function optionalOtherUsage(store: HeartbeatStore, deviceId: string): Promise<OtherUsage | undefined> {
  try {
    const parsed = OtherUsageSchema.safeParse(await store.otherUsage(deviceId));
    if (parsed.success) return parsed.data;
  } catch {
    // optional field: the heartbeat still succeeds without it
  }
  return undefined;
}

export async function handleHeartbeat(input: HeartbeatInput): Promise<HeartbeatResult> {
  const { store, now } = input;

  const auth = await authenticate(input.authorization, store);
  if (!auth.ok) return auth.result;
  const device = auth.value;

  const parsed = parseEnvelope(input.rawBody);
  if (!parsed.ok) return parsed.result;
  const envelope = parsed.value;
  const { browser, extensionVersion } = envelope;

  const { rows, blocked, skipped } = collectRows(envelope, device.deviceId, now);

  try {
    if (rows.size > 0) await store.upsertUsage([...rows.values()]);
    if (blocked.size > 0) await store.insertBlocked([...blocked.values()]);
    await store.updateDevice(device.deviceId, {
      last_seen_at: now.toISOString(),
      browser,
      extension_version: extensionVersion,
      ...(envelope.siteAccess === undefined ? {} : { site_access: envelope.siteAccess }),
    });
  } catch {
    return fail(500, "server_error");
  }

  input.log({ accepted: rows.size, skipped });
  const otherUsage = await optionalOtherUsage(store, device.deviceId);
  if (otherUsage) return { status: 200, body: { rulesVersion: device.rulesVersion, otherUsage } };
  return { status: 200, body: { rulesVersion: device.rulesVersion } };
}
