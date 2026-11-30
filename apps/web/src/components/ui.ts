const focusRing = "focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent-soft";
// Labels, nav and buttons speak in small monospace capitals; text and headings in the grotesque.
const mono = "font-mono uppercase tracking-[0.06em]";
const button =
  `inline-flex min-h-10 items-center justify-center gap-2 rounded-pill px-5 py-2 text-[13px] font-medium ${mono} transition active:scale-[.98] ` +
  focusRing;
const pill = `inline-flex items-center rounded-pill border px-2.5 py-0.5 text-[11px] font-medium ${mono} text-ink`;

export const container: string = "mx-auto min-h-screen w-full max-w-6xl p-4 pb-16 sm:p-8";
export const card: string = "w-full rounded-card border border-line bg-card p-5 sm:p-7";
export const cardTitle: string = "mb-3 text-xl font-medium tracking-[-0.02em] text-ink";
export const headline: string = "text-[clamp(30px,4.2vw,46px)] font-normal leading-[1.05] tracking-[-0.035em] text-ink";
export const pageTitle: string = `mb-6 ${headline}`;
export const eyebrow: string = `mb-2 block text-[12px] ${mono} text-accent-ink`;
export const statValue: string = "block text-[clamp(30px,3.4vw,40px)] font-normal leading-none tracking-[-0.03em] tabular-nums text-ink";
export const statLabel: string = "mt-2 block text-sm text-ink-2";
export const pageLead: string = "mt-3 max-w-2xl text-base text-ink-2";
export const label: string = `block text-[11px] ${mono} text-ink-2`;
export const link: string = "text-sm font-medium text-accent-ink underline-offset-4 hover:underline " + focusRing;
export const muted: string = "text-sm text-ink-2";
export const bar: string = "mt-1.5 h-1 overflow-hidden rounded-pill bg-shell";

export const buttonPrimary: string = `${button} bg-ink text-card shadow-glow hover:opacity-90`;
export const buttonSecondary: string = `${button} border border-line-2 bg-card text-ink hover:bg-shell`;
export const buttonDanger: string = `${button} border border-red bg-card text-ink hover:bg-red-soft`;

export const input: string =
  "min-h-10 rounded-sm border border-line-2 bg-card px-3.5 py-2 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent-soft";

export const pillGreen: string = `${pill} border-green bg-green-soft`;
// A green pill with a dot, for "Active now".
export const pillLive: string = `${pill} gap-2 border-green bg-green-soft before:size-2 before:rounded-pill before:bg-green before:ring-4 before:ring-green-soft before:content-['']`;
export const pillAmber: string = `${pill} border-amber bg-amber-soft`;
export const pillRed: string = `${pill} border-red bg-red-soft`;
export const pillAccent: string = `${pill} border-accent bg-accent-soft`;
export const pillGrey: string = `${pill} border-line-2 bg-shell`;

export const table: string = "w-full overflow-x-auto";
export const th: string = `px-3 py-2 text-left text-[11px] font-medium ${mono} text-ink-2`;
export const td: string = "border-t border-line px-3 py-2.5 text-sm text-ink";

export const navLink: string =
  `inline-flex min-h-10 items-center rounded-pill px-3 py-2 text-[13px] ${mono} text-ink-2 hover:bg-shell hover:text-ink ` + focusRing;
export const navLinkCurrent: string = "bg-accent-soft text-accent-ink";

export const alertError: string = "rounded-sm border border-red bg-red-soft p-3 text-sm text-ink";
export const alertWarning: string = "rounded-sm border border-amber bg-amber-soft p-3 text-sm text-ink";

// Loading overlay: blocks clicks at once; the grey backdrop fades in after a short delay so fast pages do not flash.
export const loadingOverlay: string =
  "fg-overlay-in fixed inset-0 z-50 flex items-center justify-center bg-ground/70 backdrop-blur-[2px]";
export const loadingPanel: string = "flex flex-col items-center gap-3 rounded-card border border-line bg-card px-6 py-5 shadow-card";
export const spinner: string = "size-10 animate-spin rounded-pill border-4 border-accent-soft border-t-accent";
