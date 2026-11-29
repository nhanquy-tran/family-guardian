import { ActionForm } from "./action-form";
import Link from "next/link";
import { CATEGORIES, SEED_CATEGORIES } from "@fg/shared";
import { categoryLabel } from "../lib/category-label";
import type { ReactElement } from "react";
import type { BlockRule } from "../lib/block-rules";
import { alertError, buttonDanger, buttonPrimary, card, input, pageTitle, pillGrey } from "./ui";

type FormAction = (formData: FormData) => void | Promise<void>;

export type BlockRulesViewProps = {
  childId: string;
  childName: string;
  rules: BlockRule[];
  error: string | null;
  actions?: { addDomainAction: FormAction; addCategoryAction: FormAction; removeRuleAction: FormAction };
};

const MESSAGES: Record<string, string> = {
  invalid_domain: "Enter a valid domain such as youtube.com",
  invalid_category: "Choose one of the listed categories",
  duplicate: "That site or category is already blocked",
  not_found: "That rule no longer exists",
  failed: "Rules could not be loaded or saved. Please try again.",
};

const LINK = "text-sm font-medium text-accent-ink underline";

/** The first 4 built-in sites per category, in the seed list order (best known first); family changes show on the Categories page. */
const EXAMPLES = Object.fromEntries(
  CATEGORIES.map((c) => [c, Object.keys(SEED_CATEGORIES).filter((d) => SEED_CATEGORIES[d] === c).slice(0, 4)]),
) as Record<(typeof CATEGORIES)[number], string[]>;

export function BlockRulesView({ childId, childName, rules, error, actions }: BlockRulesViewProps): ReactElement {
  return (
    <div className="space-y-6">
      <h1 className={pageTitle}>Rules &amp; limits for {childName}</h1>
      <Link href="/dashboard/children" className={LINK}>Back to children</Link>
      {error ? <p role="alert" className={alertError}>{MESSAGES[error] ?? MESSAGES.failed}</p> : null}

      <ActionForm action={actions?.addDomainAction} className={`${card} flex flex-wrap gap-2`}>
        <input type="hidden" name="childId" value={childId} />
        <input type="text" name="domain" required maxLength={253} placeholder="example.com" aria-label="Domain to block" className={input} />
        <button type="submit" className={buttonPrimary}>Block domain</button>
      </ActionForm>

      <ActionForm action={actions?.addCategoryAction} className={`${card} flex flex-wrap gap-2`}>
        <input type="hidden" name="childId" value={childId} />
        <select name="category" aria-label="Category to block" className={input}>
          {CATEGORIES.map((category) => (
            <option key={category} value={category}>{categoryLabel(category)}</option>
          ))}
        </select>
        <button type="submit" className={buttonPrimary}>Block category</button>
      </ActionForm>

      <details className={card}>
        <summary className="cursor-pointer font-medium">What is in each category?</summary>
        <ul className="mt-3 space-y-2 text-sm">
          {CATEGORIES.map((category) => {
            const sites = EXAMPLES[category];
            return (
              <li key={category} data-category={category}>
                <span className="font-medium">{categoryLabel(category)}</span>
                {sites.length > 0 ? ": " : null}
                {sites.map((site, i) => (
                  <span key={site}>
                    {i > 0 ? ", " : null}
                    <code>{site}</code>
                  </span>
                ))}
              </li>
            );
          })}
        </ul>
        <p className="mt-3 text-sm">
          <Link href="/dashboard/categories" className={LINK}>See every website and change its category</Link>
        </p>
      </details>

      {rules.length === 0 && error !== "failed" ? <p>No sites blocked</p> : null}

      <ul className="space-y-2">
        {rules.map((rule) => (
          <li key={rule.id} className={`${card} flex flex-wrap items-center gap-3 py-3`}>
            <span className={pillGrey}>{rule.kind}</span>
            <span className="font-medium">{rule.value}</span>
            <ActionForm action={actions?.removeRuleAction}>
              <input type="hidden" name="childId" value={childId} />
              <input type="hidden" name="ruleId" value={rule.id} />
              <button type="submit" className={buttonDanger}>Remove</button>
            </ActionForm>
          </li>
        ))}
      </ul>
    </div>
  );
}
