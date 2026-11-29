import { CATEGORIES, type Category } from "@fg/shared";
import type { ReactElement } from "react";
import type { MapRow } from "../lib/category-map";
import { ActionForm } from "./action-form";
import { categoryLabel } from "../lib/category-label";
import { CategoryMapTable } from "./category-map-table";
import { alertError, buttonDanger, buttonPrimary, buttonSecondary, card, cardTitle, input, pageTitle, pillAccent } from "./ui";

type FormAction = (formData: FormData) => void | Promise<void>;

export type CategoryMapViewProps = {
  rows: MapRow[] | null;
  checked: MapRow | null;
  error: string | null;
  changed?: { domain: string; from: Category | null; to: Category } | null;
  reset?: { domain: string; category: Category } | null;
  actions?: { saveAction: FormAction; removeAction: FormAction };
};

const MESSAGES: Record<string, string> = {
  invalid_domain: "Enter a valid website such as youtube.com",
  invalid_category: "Choose one of the listed categories",
  not_found: "That change no longer exists",
  failed: "Your change could not be saved. Please try again.",
};

const SOURCE_TEXT = { "built-in": "built-in", family: "your change", unlisted: "not in the list" } as const;

function Checked({ row, actions }: { row: MapRow; actions?: CategoryMapViewProps["actions"] }) {
  return (
    <section className={`${card} space-y-3`} aria-label={`Category of ${row.domain}`}>
      <p>
        <span className="font-medium">{row.domain}</span> is in <span className={pillAccent}>{categoryLabel(row.category)}</span>{" "}
        ({SOURCE_TEXT[row.source]})
      </p>
      {row.source === "family" ? (
        <p className="text-sm text-ink-2">
          Built-in: {categoryLabel(row.builtIn)}
          {row.override && row.override.domain !== row.domain ? ` (your change applies to all of ${row.override.domain})` : null}
        </p>
      ) : null}
      <ActionForm action={actions?.saveAction} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="domain" value={row.domain} />
        <input type="hidden" name="from" value={row.category} />
        <label className="text-sm" htmlFor="change-category">Move to</label>
        <select id="change-category" name="category" defaultValue={row.category} className={input}>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{categoryLabel(c)}</option>
          ))}
        </select>
        <button type="submit" className={buttonPrimary}>Change category</button>
      </ActionForm>
      {row.source === "family" && row.override ? (
        <ActionForm action={actions?.removeAction}>
          <input type="hidden" name="id" value={row.override.id} />
          <input type="hidden" name="domain" value={row.domain} />
          <input type="hidden" name="builtIn" value={row.builtIn} />
          <button type="submit" className={buttonDanger}>
            Reset {row.override.domain} to built-in ({categoryLabel(row.builtIn)})
          </button>
        </ActionForm>
      ) : null}
    </section>
  );
}

export function CategoryMapView({ rows, checked, error, changed, reset, actions }: CategoryMapViewProps): ReactElement {
  return (
    <div className="space-y-6">
      <h1 className={pageTitle}>Categories</h1>
      <p className="text-sm text-ink-2">
        Every website belongs to one category. Daily limits and category blocks use it. Check a website to see its category, and
        change it if another one fits better.
      </p>
      {error ? <p role="alert" className={alertError}>{MESSAGES[error] ?? MESSAGES.failed}</p> : null}
      {changed ? (
        <p role="status" className={card}>
          {changed.domain}: {changed.from ? `${categoryLabel(changed.from)} → ` : ""}{categoryLabel(changed.to)}
        </p>
      ) : null}
      {reset ? (
        <p role="status" className={card}>
          {reset.domain} is back to {categoryLabel(reset.category)}
        </p>
      ) : null}

      <form method="get" action="/dashboard/categories" className={`${card} flex flex-wrap items-center gap-2`}>
        <label htmlFor="check-domain" className="text-sm">Check a website</label>
        <input id="check-domain" type="text" name="domain" required maxLength={253} placeholder="example.com" className={input} />
        <button type="submit" className={buttonSecondary}>Check</button>
      </form>

      {checked ? <Checked row={checked} actions={actions} /> : null}

      <section className={`${card} space-y-3`}>
        <h2 className={cardTitle}>All websites and their categories</h2>
        {rows ? <CategoryMapTable rows={rows} /> : <p role="alert" className={alertError}>Categories could not be loaded. Try again.</p>}
      </section>
    </div>
  );
}
