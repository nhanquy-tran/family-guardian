import { ActionForm } from "./action-form";
import Link from "next/link";
import { CATEGORIES, type CustomCategory } from "@fg/shared";
import { CATEGORY_EXAMPLES, categoryLabel } from "../lib/category-label";
import type { ReactElement } from "react";
import type { BlockRule } from "../lib/block-rules";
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
  link,
  muted,
  pillGrey,
} from "./ui";

type FormAction = (formData: FormData) => void | Promise<void>;

export type BlockRulesViewProps = {
  childId: string;
  childName: string;
  rules: BlockRule[];
  error: string | null;
  /** The family's own categories, listed after the built-in ones. */
  customCategories?: CustomCategory[];
  actions?: { addDomainAction: FormAction; addCategoryAction: FormAction; removeRuleAction: FormAction };
};

const MESSAGES: Record<string, string> = {
  invalid_domain: "Enter a valid domain such as youtube.com",
  invalid_category: "Choose one of the listed categories",
  duplicate: "That site or category is already blocked",
  not_found: "That rule no longer exists",
  failed: "Rules could not be loaded or saved. Please try again.",
};

export function BlockRulesView({ childId, childName, rules, error, customCategories = [], actions }: BlockRulesViewProps): ReactElement {
  return (
    <div className="space-y-6">
      <PageHeader
        kicker={
          <Link href="/dashboard/children" className="hover:underline">
            Back to children
          </Link>
        }
        title={`Rules & limits for ${childName}`}
        lead="Blocks apply at once. Daily limits count every browser and reset at midnight in your timezone."
      />
      {error ? <p role="alert" className={alertError}>{MESSAGES[error] ?? MESSAGES.failed}</p> : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className={`${card} space-y-5`}>
          <div>
            <span className={eyebrow}>Blocked</span>
            <h2 className={`${cardTitle} mb-0`}>Blocked sites and categories</h2>
          </div>
          <ActionForm action={actions?.addDomainAction} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="childId" value={childId} />
            <label htmlFor="block-domain" className={`${label} w-full`}>Block a website</label>
            <input
              id="block-domain"
              type="text"
              name="domain"
              required
              maxLength={253}
              placeholder="example.com"
              aria-label="Domain to block"
              className={`${input} min-w-0 flex-1`}
            />
            <button type="submit" className={buttonPrimary}>Block domain</button>
          </ActionForm>
          <ActionForm action={actions?.addCategoryAction} className="flex flex-wrap items-center gap-2">
            <input type="hidden" name="childId" value={childId} />
            <label htmlFor="block-category" className={`${label} w-full`}>Block a category</label>
            <select id="block-category" name="category" aria-label="Category to block" className={`${input} min-w-0 flex-1`}>
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>{categoryLabel(category)}</option>
              ))}
              {customCategories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <button type="submit" className={buttonSecondary}>Block category</button>
          </ActionForm>

          {rules.length === 0 && error !== "failed" ? <p className={muted}>No sites blocked</p> : null}
          {rules.length > 0 ? (
            <ul className="divide-y divide-line border-t border-line">
              {rules.map((rule) => (
                <li key={rule.id} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="min-w-0 flex-1 break-words text-ink">
                    {rule.kind === "category" && !(CATEGORIES as readonly string[]).includes(rule.value)
                      ? categoryLabel(rule.value, customCategories)
                      : rule.value}
                  </span>
                  <span className={pillGrey}>{rule.kind}</span>
                  <ActionForm action={actions?.removeRuleAction}>
                    <input type="hidden" name="childId" value={childId} />
                    <input type="hidden" name="ruleId" value={rule.id} />
                    <button type="submit" className={buttonDanger}>Remove</button>
                  </ActionForm>
                </li>
              ))}
            </ul>
          ) : null}
        </section>

        <details className={`${card} group self-start`}>
          <summary className="flex cursor-pointer list-none items-end justify-between gap-3 text-ink [&::-webkit-details-marker]:hidden">
            <span>
              <span className={eyebrow}>Categories</span>
              <span className="text-xl font-medium tracking-[-0.02em]">What is in each category?</span>
            </span>
            <span aria-hidden className={`${label} shrink-0 group-open:hidden`}>Show +</span>
            <span aria-hidden className={`${label} hidden shrink-0 group-open:inline`}>Hide −</span>
          </summary>
          <ul className="mt-4 divide-y divide-line text-sm">
            {CATEGORIES.map((category) => {
              const sites = CATEGORY_EXAMPLES[category];
              return (
                <li key={category} data-category={category} className="py-2.5">
                  <span className="font-medium text-ink">{categoryLabel(category)}</span>
                  {sites.length > 0 ? ": " : null}
                  {sites.map((site, i) => (
                    <span key={site} className="text-ink-2">
                      {i > 0 ? ", " : null}
                      <code>{site}</code>
                    </span>
                  ))}
                </li>
              );
            })}
          </ul>
          <p className="mt-4">
            <Link href="/dashboard/categories" className={link}>See every website and change its category</Link>
          </p>
        </details>
      </div>
    </div>
  );
}
