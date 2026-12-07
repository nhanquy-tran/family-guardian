import Link from "next/link";
import { type FamilyParent, type ParentsData, parentsErrorMessage } from "../lib/family-parents";
import { ActionForm } from "./action-form";
import { LocalTime } from "./local-time";
import { alertError, buttonDanger, buttonPrimary, buttonSecondary, card, cardTitle, input, link, muted, pillGreen } from "./ui";

type Action = (formData: FormData) => Promise<void>;

export type ParentsCardProps = {
  data: ParentsData;
  notice?: "sent" | "nomail";
  error?: string;
  confirmRemoveId: string | null;
  signInUrl: string;
  inviteAction: Action;
  cancelAction: Action;
  removeAction: Action;
};

const SETTINGS = "/dashboard/settings";

function ParentRow({ parent, confirm, removeAction }: { parent: FamilyParent; confirm: boolean; removeAction: Action }) {
  return (
    <li className="space-y-3 border-t border-line pt-3 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="min-w-0 break-all text-ink">{parent.email}</span>
        {parent.you ? <span className={muted}>(you)</span> : null}
        <span className={`${muted} flex-1`}>
          Joined <LocalTime iso={parent.joinedAt} />
        </span>
        {parent.you ? null : (
          <a href={`${SETTINGS}?removeParent=${encodeURIComponent(parent.userId)}`} className={link}>
            Remove
          </a>
        )}
      </div>
      {confirm && !parent.you ? (
        <div role="alertdialog" className={`${alertError} space-y-3`}>
          <p>
            Remove {parent.email} from the family? They will no longer see your children or change rules. They keep their
            Google sign-in and start with an empty family.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <ActionForm action={removeAction} className="inline">
              <input type="hidden" name="userId" value={parent.userId} />
              <button type="submit" className={buttonDanger}>Yes, remove</button>
            </ActionForm>
            <Link href={SETTINGS} className={link}>
              Cancel
            </Link>
          </div>
        </div>
      ) : null}
    </li>
  );
}

function Notice({ notice, signInUrl }: { notice?: "sent" | "nomail"; signInUrl: string }) {
  if (notice === "sent") return <p role="status" className={pillGreen}>Invite sent</p>;
  if (notice !== "nomail") return null;
  return (
    <p role="status" className={alertError}>
      The invite is saved, but we could not send the e-mail. Share this sign-in link with them: <span className="break-all">{signInUrl}</span>
    </p>
  );
}

export function ParentsCard(props: ParentsCardProps) {
  const { data, confirmRemoveId, cancelAction, removeAction, inviteAction } = props;
  const message = parentsErrorMessage(props.error);
  return (
    <section className={`${card} max-w-2xl space-y-5`}>
      <div>
        <h2 className={cardTitle}>Parents</h2>
        <p className={muted}>
          Every parent of the family sees the same children and data and has the same rights. Invite the other parent by
          the e-mail address of their Google account.
        </p>
      </div>
      {message ? <p role="alert" className={alertError}>{message}</p> : null}
      <Notice notice={props.notice} signInUrl={props.signInUrl} />
      {data.ok ? (
        <>
          <ul className="space-y-3">
            {data.parents.map((parent) => (
              <ParentRow key={parent.userId} parent={parent} confirm={confirmRemoveId === parent.userId} removeAction={removeAction} />
            ))}
          </ul>
          <div className="space-y-2">
            <h3 className="font-medium">Open invites</h3>
            {data.invites.length === 0 ? <p className={muted}>No open invites.</p> : null}
            <ul className="space-y-2">
              {data.invites.map((invite) => (
                <li key={invite.id} className="flex flex-wrap items-center gap-3">
                  <span className="min-w-0 flex-1 break-all">
                    {invite.email} <span className={muted}>· expires <LocalTime iso={invite.expiresAt} /></span>
                  </span>
                  <ActionForm action={cancelAction} className="inline">
                    <input type="hidden" name="inviteId" value={invite.id} />
                    <button type="submit" className={buttonSecondary}>Cancel</button>
                  </ActionForm>
                </li>
              ))}
            </ul>
          </div>
          <ActionForm action={inviteAction} className="flex flex-wrap gap-2 border-t border-line pt-4">
            <input
              name="email"
              type="text"
              inputMode="email"
              autoComplete="off"
              required
              maxLength={254}
              aria-label="E-mail of the parent to invite"
              placeholder="name@gmail.com"
              className={`${input} min-w-0 flex-1`}
            />
            <button type="submit" className={buttonPrimary}>Invite</button>
          </ActionForm>
        </>
      ) : (
        <p role="alert" className={alertError}>Could not load parents</p>
      )}
    </section>
  );
}
