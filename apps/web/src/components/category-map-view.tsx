import { CATEGORIES, CATEGORY_NAME_MAX, MAX_CUSTOM_CATEGORIES, type Category, type CategoryKey, type CustomCategory } from "@fg/shared";
import type { ReactElement } from "react";
import type { MapRow } from "../lib/category-map";
import { ActionForm } from "./action-form";
import { categoryLabel } from "../lib/category-label";
import { CategoryMapTable } from "./category-map-table";
import { PageHeader } from "./page-header";
import {
  alertError,
  buttonDanger,
  buttonPrimary,
  buttonSecondary,
  card,
  cardTitle,
  eyebrow,
  input,
  label,
  muted,
  pillAccent,
} from "./ui";

type FormAction = (formData: FormData) => void | Promise<void>;

export type CategoryMapViewProps = {
  rows: MapRow[] | null;
  checked: MapRow | null;
  error: string | null;
  changed?: { domain: string; from: CategoryKey | null; to: CategoryKey } | null;
  reset?: { domain: string; category: Category } | null;
  /** The family's own categories, offered in "Move to" after the built-in ones. */
  customCategories?: CustomCategory[];
  actions?: { saveAction: FormAction; removeAction: FormAction };
  categoryActions?: { createCategoryAction: FormAction; renameCategoryAction: FormAction; deleteCategoryAction: FormAction };
};

const MESSAGES: Record<string, string> = {
  invalid_domain: "Enter a valid website such as youtube.com",
  invalid_category: "Choose one of the listed categories",
  not_found: "That change no longer exists",
  invalid_name: `Enter a category name of 1 to ${CATEGORY_NAME_MAX} characters`,
  duplicate: "A category with that name already exists",
  too_many: `You can have up to ${MAX_CUSTOM_CATEGORIES} categories of your own`,
  failed: "Your change could not be saved. Please try again.",
};

const SOURCE_TEXT = { "built-in": "built-in", family: "your change", unlisted: "not in the list" } as const;

function YourCategories({
  categories,
  actions,
}: {
  categories: CustomCategory[];
  actions?: CategoryMapViewProps["categoryActions"];
}) {
  return (
    <section className={`${card} space-y-4`} aria-label="Your categories">
      <div>
        <span className={eyebrow}>Your categories</span>
        <h2 className={`${cardTitle} mb-1`}>Your categories</h2>
        <p className={muted}>Make your own category, then move websites into it. Limits and blocks work on it like on the others.</p>
      </div>
      {categories.length > 0 ? (
        <ul className="divide-y divide-line border-y border-line">
          {categories.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-2 py-3">
              <ActionForm action={actions?.renameCategoryAction} className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <input type="hidden" name="id" value={c.id} />
                <input
                  type="text"
                  name="name"
                  required
                  maxLength={CATEGORY_NAME_MAX}
                  defaultValue={c.name}
                  aria-label={`Name of ${c.name}`}
                  className={`${input} min-w-0 flex-1`}
                />
                <button type="submit" className={buttonSecondary}>Rename</button>
              </ActionForm>
              <ActionForm action={actions?.deleteCategoryAction}>
                <input type="hidden" name="id" value={c.id} />
                <button type="submit" className={buttonDanger} aria-label={`Delete ${c.name}`}>Delete</button>
              </ActionForm>
            </li>
          ))}
        </ul>
      ) : null}
      {categories.length > 0 ? <p className={muted}>Deleting a category moves its websites back to their built-in category and removes its limits and blocks.</p> : null}
      <ActionForm action={actions?.createCategoryAction} className="flex flex-wrap items-center gap-2">
        <label htmlFor="new-category" className={`${label} w-full`}>New category</label>
        <input
          id="new-category"
          type="text"
          name="name"
          required
          maxLength={CATEGORY_NAME_MAX}
          placeholder="School videos"
          className={`${input} min-w-0 flex-1`}
        />
        <button type="submit" className={buttonPrimary}>Add category</button>
      </ActionForm>
    </section>
  );
}

function Checked({
  row,
  actions,
  custom,
}: {
  row: MapRow;
  actions?: CategoryMapViewProps["actions"];
  custom: readonly CustomCategory[];
}) {
  return (
    <section className={`${card} space-y-5`} aria-label={`Category of ${row.domain}`}>
      <div>
        <span className={eyebrow}>Checked website</span>
        <p className="text-[clamp(22px,3vw,30px)] leading-tight tracking-[-0.03em] text-ink">
          <span className="break-words">{row.domain}</span> is in <span className={`${pillAccent} align-middle`}>{categoryLabel(row.category, custom)}</span>{" "}
          <span className="align-middle text-sm tracking-normal text-ink-2">({SOURCE_TEXT[row.source]})</span>
        </p>
        {row.source === "family" ? (
          <p className={`${muted} mt-2`}>
            Built-in: {categoryLabel(row.builtIn)}
            {row.override && row.override.domain !== row.domain ? ` (your change applies to all of ${row.override.domain})` : null}
          </p>
        ) : null}
      </div>
      <ActionForm action={actions?.saveAction} className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
        <input type="hidden" name="domain" value={row.domain} />
        <input type="hidden" name="from" value={row.category} />
        <label className={label} htmlFor="change-category">Move to</label>
        <select id="change-category" name="category" defaultValue={row.category} className={`${input} min-w-0 flex-1 sm:flex-none`}>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{categoryLabel(c)}</option>
          ))}
          {custom.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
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

export function CategoryMapView({
  rows,
  checked,
  error,
  changed,
  reset,
  customCategories = [],
  actions,
  categoryActions,
}: CategoryMapViewProps): ReactElement {
  const custom = [...customCategories].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Every website has a category"
        title="Categories"
        lead="Daily limits and category blocks use it. Check a website to see its category, and change it if another one fits better."
      />
      {error ? <p role="alert" className={alertError}>{MESSAGES[error] ?? MESSAGES.failed}</p> : null}
      {changed ? (
        <p role="status" className={`${card} py-4 sm:py-4`}>
          {changed.domain}: {changed.from ? `${categoryLabel(changed.from, custom)} → ` : ""}{categoryLabel(changed.to, custom)}
        </p>
      ) : null}
      {reset ? (
        <p role="status" className={`${card} py-4 sm:py-4`}>
          {reset.domain} is back to {categoryLabel(reset.category)}
        </p>
      ) : null}

      <form method="get" action="/dashboard/categories" className={`${card} flex flex-wrap items-center gap-2`}>
        <label htmlFor="check-domain" className={`${label} w-full`}>Check a website</label>
        <input
          id="check-domain"
          type="text"
          name="domain"
          required
          maxLength={253}
          placeholder="example.com"
          defaultValue={checked?.domain}
          className={`${input} min-w-0 flex-1`}
        />
        <button type="submit" className={buttonSecondary}>Check</button>
      </form>

      {checked ? <Checked row={checked} actions={actions} custom={custom} /> : null}

      <YourCategories categories={custom} actions={categoryActions} />

      <section className={`${card} space-y-4`}>
        <div>
          <span className={eyebrow}>All websites</span>
          <h2 className={`${cardTitle} mb-0`}>All websites and their categories</h2>
        </div>
        {rows ? <CategoryMapTable rows={rows} customCategories={custom} /> : <p role="alert" className={alertError}>Categories could not be loaded. Try again.</p>}
      </section>
    </div>
  );
}
