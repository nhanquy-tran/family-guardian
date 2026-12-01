import { ActionForm } from "./action-form";
import { CATEGORIES, type CustomCategory } from "@fg/shared";
import type { ReactElement } from "react";
import { CATEGORY_EXAMPLES, categoryLabel } from "../lib/category-label";
import type { DailyLimit } from "../lib/daily-limits";
import { alertError, buttonPrimary, card, cardTitle, eyebrow, input, label, muted } from "./ui";

export type DailyLimitsCardProps = {
  childId: string;
  limits: DailyLimit[];
  error: string | null;
  /** The family's own categories, one row each after the built-in ones. */
  customCategories?: CustomCategory[];
  action?: (formData: FormData) => void | Promise<void>;
};

function MinutesInput({ name, value }: { name: string; value: number | undefined }) {
  return (
    <span className="flex shrink-0 items-center gap-2">
      <input
        className={`${input} w-24 text-right tabular-nums`}
        type="number"
        min={5}
        max={1440}
        step={1}
        name={name}
        defaultValue={value}
      />
      <span className={label}>min</span>
    </span>
  );
}

function message(error: string): string {
  if (error === "invalid_minutes") return "Enter whole minutes between 5 and 1440, or leave a field empty for no limit.";
  if (error === "not_found") return "This child was not found. Reload the page and try again.";
  return "Limits could not be loaded or saved. Please try again.";
}

export function DailyLimitsCard({ childId, limits, error, customCategories = [], action }: DailyLimitsCardProps): ReactElement {
  return (
    <section className={`${card} space-y-4`}>
      <div>
        <span className={eyebrow}>Daily limits</span>
        <h2 className={`${cardTitle} mb-1`}>Minutes per day</h2>
        <p className={muted}>Minutes per day for each category. Leave empty for no limit.</p>
      </div>
      {error ? (
        <p role="alert" className={alertError}>
          {message(error)}
        </p>
      ) : null}
      <ActionForm action={action} className="flex flex-col">
        <input type="hidden" name="childId" value={childId} />
        <div className="divide-y divide-line">
          {CATEGORIES.map((category) => {
            const current = limits.find((l) => l.category === category);
            const examples = CATEGORY_EXAMPLES[category];
            return (
              <label key={category} className="flex items-center justify-between gap-3 py-3 text-sm text-ink">
                <span className="min-w-0">
                  <span className="block">{categoryLabel(category)}</span>
                  {examples.length > 0 ? (
                    <span className="block truncate text-xs text-ink-2">{examples.slice(0, 3).join(", ")} …</span>
                  ) : null}
                </span>
                <MinutesInput name={`limit_${category}`} value={current?.minutesPerDay} />
              </label>
            );
          })}
          {customCategories.map((c) => (
            <label key={c.id} className="flex items-center justify-between gap-3 py-3 text-sm text-ink">
              <span className="min-w-0">
                <span className="block break-words">{c.name}</span>
                <span className="block text-xs text-ink-2">Your category</span>
              </span>
              <MinutesInput name={`limit_${c.id}`} value={limits.find((l) => l.category === c.id)?.minutesPerDay} />
            </label>
          ))}
        </div>
        <div className="mt-4 flex justify-end border-t border-line pt-4">
          <button type="submit" className={buttonPrimary}>
            Save limits
          </button>
        </div>
      </ActionForm>
    </section>
  );
}
