import type { Metadata } from "next";
import { card, container, pageTitle } from "../../components/ui";
import { RETENTION_MONTHS } from "../../lib/retention";

export const metadata: Metadata = {
  title: "Privacy policy · Family Guardian",
};

export default function PrivacyPage() {
  return (
    <main className={`${container} max-w-3xl`}>
      <article className={`${card} space-y-6 leading-relaxed`}>
      <h1 className={pageTitle}>Privacy policy</h1>
      <p className="text-sm text-ink-2">Last updated: 7 December 2026</p>

      <p>
        Family Guardian helps parents see which websites their child uses on a computer, for how long, and to block
        sites they choose. It consists of a browser extension installed on the child&apos;s computer by a parent, and a
        web dashboard for parents.
      </p>

      <h2 className="text-xl font-semibold">What the extension collects</h2>
      <ul className="list-disc space-y-1 pl-6">
        <li>
          The website domain of the active tab (for example <code>youtube.com</code>). For a few sites that run many
          services under one domain (<code>google.com</code>, <code>microsoft.com</code>, <code>live.com</code>,{" "}
          <code>office.com</code>, <code>apple.com</code> and <code>yahoo.com</code>) the domain includes the service
          name, for example <code>docs.google.com</code>, but never the page address.
        </li>
        <li>Seconds of use per minute for that domain, while the person was active</li>
        <li>The blocked domain, with the time, when a parent&apos;s rule blocked a site</li>
        <li>The browser name, the operating system name and the extension version</li>
      </ul>

      <h2 className="text-xl font-semibold">What is never collected</h2>
      <p>
        Full web addresses, page titles, page content, search terms, keystrokes and screenshots. Also never
        messages, form data, passwords or location.
      </p>

      <h2 className="text-xl font-semibold">Parents&apos; data</h2>
      <p>Parents sign in with Google. We store their name, e-mail address and the children and devices they add.</p>
      <p>
        A parent can invite another adult, for example the other parent, by the e-mail address of their Google account. We
        store the invited e-mail address until the invite is accepted, or for up to 14 days if it is not, and send one
        invite e-mail to it. Once accepted, the invited person is a parent of the family like the first one: every parent
        of a family sees the same data and has the same rights. Inviting a parent collects nothing new from the child.
      </p>

      <h2 className="text-xl font-semibold">How data is used and shared</h2>
      <p>
        Data is used only to show reports, enforce blocking rules and send alerts to the parents of that family. It is
        not sold, not used for advertising and not shared with third parties, except the service providers that host
        it: Supabase (database), Vercel (web hosting) and Resend (e-mail). Data is sent over HTTPS.
      </p>

      <h2 className="text-xl font-semibold">Retention and deletion</h2>
      <p>
        Usage and block history is kept for {RETENTION_MONTHS} months and then deleted automatically. A parent can
        delete a child (with its devices and history) or a device in the dashboard at any time, which deletes the
        related data. Deleting a whole account is done on request: use the contact link below.
      </p>

      <h2 className="text-xl font-semibold">Contact</h2>
      <p>
        Questions or deletion requests:{" "}
        <a className="font-medium text-accent-ink underline" href="https://github.com/nhanquy-tran/family-guardian/issues">
          open an issue on the project page
        </a>
        .
      </p>
      </article>
    </main>
  );
}
