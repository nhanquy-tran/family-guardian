import { ActionForm } from "./action-form";
import type { ReactElement } from "react";
import { alertError, buttonPrimary, card, cardTitle, eyebrow, input, label, muted } from "./ui";

export type AllowedHoursCardProps = {
  childId: string;
  hours: { start: string; end: string } | null;
  error: string | null;
  action?: (formData: FormData) => void | Promise<void>;
};

function message(error: string): string {
  if (error === "invalid_hours") return "Enter a start and an end time that are different, or leave both empty.";
  if (error === "not_found") return "This child was not found. Reload the page and try again.";
  return "Allowed hours could not be saved. Please try again.";
}

export function AllowedHoursCard({ childId, hours, error, action }: AllowedHoursCardProps): ReactElement {
  return (
    <section className={`${card} space-y-4`}>
      <div>
        <span className={eyebrow}>Allowed hours</span>
        <h2 className={`${cardTitle} mb-1`}>When browsing is allowed</h2>
        <p className={muted}>
          Browsing is paused outside this window, in your family timezone. Start and end must be set together; leave both
          empty to remove the limit.
        </p>
      </div>
      {error ? (
        <p role="alert" className={alertError}>
          {message(error)}
        </p>
      ) : null}
      <ActionForm action={action} className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="childId" value={childId} />
        <label className="flex flex-col gap-1.5">
          <span className={label}>Start</span>
          <input className={input} type="time" name="allowed_start" defaultValue={hours?.start} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={label}>End</span>
          <input className={input} type="time" name="allowed_end" defaultValue={hours?.end} />
        </label>
        <button type="submit" className={`${buttonPrimary} sm:ml-auto`}>
          Save allowed hours
        </button>
      </ActionForm>
    </section>
  );
}
