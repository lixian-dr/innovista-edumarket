import Link from 'next/link';
import type { ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'text' | 'danger';

export function buttonClass(variant: Variant = 'primary', opts: { full?: boolean; small?: boolean } = {}) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-lg font-bold transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:bg-line disabled:text-slate disabled:border-line';
  const size = opts.small ? 'min-h-11 px-4 text-sm' : 'min-h-12 px-6 text-base';
  const width = opts.full ? 'w-full' : '';
  const look = {
    primary: 'bg-brand text-white hover:bg-brand-dark',
    secondary: 'border-2 border-brand bg-white text-brand hover:bg-brand-tint',
    text: 'text-brand underline underline-offset-4 hover:text-brand-dark px-2',
    danger: 'border-2 border-danger bg-white text-danger hover:bg-danger-tint',
  }[variant];
  return [base, size, width, look].join(' ');
}

export function ButtonLink({
  href,
  children,
  variant = 'primary',
  full,
  small,
}: {
  href: string;
  children: ReactNode;
  variant?: Variant;
  full?: boolean;
  small?: boolean;
}) {
  return (
    <Link href={href} className={buttonClass(variant, { full, small })}>
      {children}
    </Link>
  );
}

type Tone = 'brand' | 'dark' | 'outline' | 'success' | 'warning' | 'danger' | 'neutral';
export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  const look = {
    brand: 'bg-brand-tint text-brand',
    dark: 'bg-ink text-white',
    outline: 'border border-ink text-ink',
    success: 'bg-success-tint text-success',
    warning: 'bg-warning-tint text-warning',
    danger: 'bg-danger-tint text-danger',
    neutral: 'bg-surface text-ink border border-line',
  }[tone];
  return <span className={`inline-block rounded px-2 py-1 text-xs font-bold ${look}`}>{children}</span>;
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-xl border border-line bg-white p-4 ${className}`}>{children}</section>;
}

export function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-4">
      <h1 className="font-heading text-2xl font-bold text-ink md:text-3xl">{children}</h1>
      {sub ? <p className="mt-1 text-slate">{sub}</p> : null}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-4">
      <h2 className="font-heading text-lg font-semibold text-ink">{children}</h2>
      {action}
    </div>
  );
}

export function Empty({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line bg-white p-8 text-center">
      <p className="font-heading text-lg font-semibold">{title}</p>
      {body ? <p className="mt-2 text-slate">{body}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'success' | 'warning' | 'danger'; children: ReactNode }) {
  const look = {
    info: 'border-brand bg-brand-tint text-ink',
    success: 'border-success bg-success-tint text-ink',
    warning: 'border-warning bg-warning-tint text-ink',
    danger: 'border-danger bg-danger-tint text-ink',
  }[tone];
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={`rounded-lg border px-4 py-3 text-sm ${look}`}>
      {children}
    </div>
  );
}

export const inputClass =
  'block w-full min-h-12 rounded-lg border border-slate bg-white px-3 text-base text-ink placeholder:text-slate focus:outline-3 focus:outline-offset-1 focus:outline-brand';

export function Field({
  label,
  name,
  help,
  optional,
  optionalLabel,
  children,
}: {
  label: string;
  name: string;
  help?: string;
  optional?: boolean;
  optionalLabel?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-sm font-bold">
        {label}
        {optional ? <span className="font-normal text-slate"> ({optionalLabel ?? 'optional'})</span> : null}
      </label>
      {children}
      {help ? <p className="text-xs text-slate">{help}</p> : null}
    </div>
  );
}

export function Price({ amount, className = '' }: { amount: number | string; className?: string }) {
  const n = Math.trunc(Number(amount));
  const digits = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return <span className={`font-heading font-bold text-brand ${className}`}>{`${n < 0 ? '-' : ''}TZS ${digits}`}</span>;
}

export function Row({ label, value, strong }: { label: ReactNode; value: ReactNode; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 ${strong ? 'font-bold' : ''}`}>
      <span>{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}

export function Icon({ name, className = 'h-6 w-6' }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name]}
    </svg>
  );
}

type IconName = keyof typeof ICONS;
const ICONS = {
  home: <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" />,
  grid: <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />,
  cart: (
    <>
      <path d="M3 4h2l2.5 11h10L20 7H6.5" />
      <circle cx="9" cy="19" r="1.5" />
      <circle cx="17" cy="19" r="1.5" />
    </>
  ),
  download: <path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14" />,
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </>
  ),
  file: (
    <>
      <path d="M6 3h9l4 4v14H6z" />
      <path d="M15 3v4h4" />
    </>
  ),
  flask: <path d="M9 3h6M10 3v6l-5 10a1.5 1.5 0 0 0 1.4 2h11.2A1.5 1.5 0 0 0 19 19L14 9V3" />,
  pen: <path d="M4 20l1-4L16 5l3 3L8 19z" />,
  check: <path d="M5 12l5 5 9-10" />,
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  chevron: <path d="M9 6l6 6-6 6" />,
  back: <path d="M15 6l-6 6 6 6" />,
  heart: <path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" />,
  star: <path d="M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9 6.6 19.8l1.1-6.1L3.2 9.4l6.1-.8z" />,
  alert: <path d="M12 4l9 16H3zM12 10v4M12 17v.5" />,
  chart: <path d="M4 20V10M10 20V4M16 20v-7M21 20H3" />,
  box: <path d="M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8" />,
  wallet: (
    <>
      <rect x="3" y="6" width="18" height="13" rx="2" />
      <path d="M3 10h18M7 15h4" />
    </>
  ),
  truck: <path d="M3 6h11v9H3zM14 9h4l3 3v3h-7M7 18a1.5 1.5 0 1 0 0-.1M17 18a1.5 1.5 0 1 0 0-.1" />,
  message: <path d="M4 5h16v11H8l-4 4z" />,
};
