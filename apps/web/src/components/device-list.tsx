import { ActionForm } from "./action-form";
import Link from "next/link";
import { type ChildDevices, deviceErrorMessage } from "../lib/devices/devices";
import { browserLabel, deviceActivity, deviceLabel, formatLastSeen } from "../lib/devices/status";
import { alertError, buttonDanger, buttonSecondary, card, eyebrow, input, link, muted, pillAmber, pillGrey, pillLive } from "./ui";

const STATUS_TEXT = { active: "Active now", idle: "Not active", offline: "Offline" } as const;
const STATUS_PILL = { active: pillLive, idle: pillGrey, offline: pillAmber } as const;

export type DeviceListProps = {
  groups: ChildDevices[];
  now: Date;
  error?: string;
  confirmRemoveId: string | null;
  renameAction: (formData: FormData) => Promise<void>;
  removeAction: (formData: FormData) => Promise<void>;
};

export function DeviceList({ groups, now, error, confirmRemoveId, renameAction, removeAction }: DeviceListProps) {
  const message = deviceErrorMessage(error);
  return (
    <div className="space-y-10">
      {message && (
        <p role="alert" className={alertError}>
          {message}
        </p>
      )}
      {groups.map((child) => (
        <section key={child.id} className="space-y-4">
          <div>
            <span className={eyebrow}>
              {child.devices.length} {child.devices.length === 1 ? "browser" : "browsers"}
            </span>
            <h2 className="text-[28px] font-normal leading-none tracking-[-0.03em] text-ink">{child.name}</h2>
          </div>
          {child.devices.length === 0 && (
            <p className={muted}>
              No devices yet.{" "}
              <Link href="/dashboard/children" className={link}>
                Go to children
              </Link>
            </p>
          )}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {child.devices.map((device) => {
              const status = deviceActivity(device.last_seen_at, now);
              return (
                <div key={device.id} className={`${card} space-y-4`}>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="min-w-0 flex-1 break-words text-xl tracking-[-0.02em] text-ink">{deviceLabel(device)}</span>
                    <span data-status={status} className={STATUS_PILL[status]}>
                      {STATUS_TEXT[status]}
                    </span>
                  </div>
                  <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
                    <span>{browserLabel(device.browser)} · {device.os}</span>
                    <span>Version {device.extension_version ?? "unknown"}</span>
                    <span>Last seen {formatLastSeen(device.last_seen_at, now)}</span>
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                    <ActionForm action={renameAction} className="flex min-w-0 flex-1 flex-wrap gap-2">
                      <input type="hidden" name="deviceId" value={device.id} />
                      <input name="name" maxLength={40} required aria-label="Device name" placeholder="New name" className={`${input} min-w-0 flex-1`} />
                      <button type="submit" className={buttonSecondary}>Rename</button>
                    </ActionForm>
                    <a href={`/dashboard/devices?remove=${encodeURIComponent(device.id)}`} className={link}>
                      Remove
                    </a>
                  </div>
                  {confirmRemoveId === device.id && (
                    <div role="alertdialog" className={`${alertError} space-y-3`}>
                      <p>
                        Remove {deviceLabel(device)} from {child.name}? This will delete the device and its usage history.
                        This cannot be undone.
                      </p>
                      <div className="flex flex-wrap items-center gap-3">
                        <ActionForm action={removeAction} className="inline">
                          <input type="hidden" name="deviceId" value={device.id} />
                          <button type="submit" className={buttonDanger}>Yes, remove</button>
                        </ActionForm>
                        <Link href="/dashboard/devices" className={link}>
                          Cancel
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
