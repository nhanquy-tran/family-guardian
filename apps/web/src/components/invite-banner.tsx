import { inviteErrorMessage } from "../lib/family-parents";
import { ActionForm } from "./action-form";
import { alertError, alertWarning, buttonPrimary } from "./ui";

export function InviteBanner({
  familyName,
  error,
  action,
}: {
  familyName: string | null;
  error?: string;
  action: () => Promise<void>;
}) {
  const message = inviteErrorMessage(error);
  return (
    <>
      {message ? <p role="alert" className={alertError}>{message}</p> : null}
      {familyName ? (
        <div className={`${alertWarning} flex flex-wrap items-center justify-between gap-3`}>
          <p>You were invited to join {familyName}</p>
          <ActionForm action={action} className="inline">
            <button type="submit" className={buttonPrimary}>Join</button>
          </ActionForm>
        </div>
      ) : null}
    </>
  );
}
