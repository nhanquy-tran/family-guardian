import { ActionForm } from "./action-form";
import { LocalTime } from "./local-time";
import Link from "next/link";
import type { ReactElement } from "react";
import type { ChildRow } from "../lib/children";
import { PAIRING_ERROR_MESSAGES, type PairingErrorReason } from "../lib/pairing/create-code";
import { PageHeader } from "./page-header";
import { alertError, buttonDanger, buttonPrimary, buttonSecondary, card, eyebrow, input, label, link, muted } from "./ui";

type FormAction = (formData: FormData) => void | Promise<void>;

export type ChildrenListProps = {
  items: Pick<ChildRow, "id" | "name">[];
  activeCodes: Record<string, { code: string; expiresAt: string }>;
  error: string | null;
  pairError: { childId: string; reason: PairingErrorReason } | null;
  confirmDelete: string | null;
  actions: {
    addChildAction: FormAction;
    renameChildAction: FormAction;
    deleteChildAction: FormAction;
    createCodeAction: FormAction;
  };
};

export function ChildrenList({
  items,
  activeCodes,
  error,
  pairError,
  confirmDelete,
  actions,
}: ChildrenListProps): ReactElement {
  const pending = items.find((child) => child.id === confirmDelete);

  return (
    <div className="space-y-6">
      <PageHeader
        kicker="Family"
        title="Children"
        lead="Add each child, pair their browsers with a code, and set what they can use."
      />
      {error ? <p role="alert" className={alertError}>{error}</p> : null}

      <ActionForm action={actions.addChildAction} className={`${card} flex flex-wrap items-center gap-2`}>
        <label htmlFor="new-child" className={`${label} w-full`}>Add a child</label>
        <input
          id="new-child"
          name="name"
          required
          maxLength={50}
          placeholder="Child's name"
          aria-label="Child's name"
          className={`${input} min-w-0 flex-1`}
        />
        <button type="submit" className={buttonPrimary}>Add child</button>
      </ActionForm>

      {items.length === 0 ? <p className={muted}>No children yet</p> : null}

      <ul className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {items.map((child) => {
          const active = activeCodes[child.id];
          return (
            <li key={child.id} className={`${card} space-y-5`}>
              <div>
                <span className={eyebrow}>Child</span>
                <p className="text-[28px] font-normal leading-none tracking-[-0.03em] text-ink">{child.name}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href={`/dashboard/children/${encodeURIComponent(child.id)}/rules`} className={buttonSecondary}>Rules &amp; limits</a>
                <a href={`/dashboard/children/${encodeURIComponent(child.id)}/homework`} className={buttonSecondary}>Homework</a>
              </div>
              <div className="space-y-3 border-t border-line pt-5">
                <ActionForm action={actions.createCodeAction} className="flex items-center gap-2">
                  <input type="hidden" name="childId" value={child.id} />
                  <button type="submit" className={buttonPrimary}>Pair a device</button>
                </ActionForm>
                {active ? (
                  <p className="text-sm text-ink-2">
                    Pairing code <strong className="font-mono text-2xl tracking-[0.12em] text-ink">{active.code}</strong>
                    <span className="block">Valid until <LocalTime iso={active.expiresAt} /></span>
                  </p>
                ) : null}
                {pairError?.childId === child.id ? (
                  <div role="alert" className={`${alertError} space-y-2`}>
                    <p>{PAIRING_ERROR_MESSAGES[pairError.reason]}</p>
                    {pairError.reason === "in-use" ? (
                      <ActionForm action={actions.createCodeAction}>
                        <input type="hidden" name="childId" value={child.id} />
                        <button type="submit" className={buttonPrimary}>Generate another code</button>
                      </ActionForm>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
                <ActionForm action={actions.renameChildAction} className="flex min-w-0 flex-1 flex-wrap gap-2">
                  <input type="hidden" name="id" value={child.id} />
                  <input name="name" required maxLength={50} defaultValue={child.name} aria-label="New name" className={`${input} min-w-0 flex-1`} />
                  <button type="submit" className={buttonSecondary}>Rename</button>
                </ActionForm>
                <a href={`/dashboard/children?confirmDelete=${encodeURIComponent(child.id)}`} className={link}>Delete</a>
              </div>
            </li>
          );
        })}
      </ul>

      {pending ? (
        <ActionForm action={actions.deleteChildAction} className={`${card} space-y-3 border-red`}>
          <input type="hidden" name="id" value={pending.id} />
          <p>
            Delete {pending.name}? This also deletes its devices and usage history. Its block history is deleted too.
          </p>
          <div className="flex items-center gap-3">
            <button type="submit" className={buttonDanger}>Confirm delete</button>
          </div>
        </ActionForm>
      ) : null}
      {pending ? <Link href="/dashboard/children" className={link}>Cancel</Link> : null}
    </div>
  );
}
