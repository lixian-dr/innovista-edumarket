'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

/** Section navigation for the seller and admin areas: a side menu on desktop, a scrolling tab row on phones. */
export function SideNav({ items, label, root }: { items: { href: string; label: string; badge?: number }[]; label: string; root: string }) {
  const path = usePathname();
  const isActive = (href: string) => (href === root ? path === root : path.startsWith(href));
  return (
    <nav aria-label={label} className="-mx-4 mb-4 overflow-x-auto border-b border-line bg-white md:mx-0 md:mb-0 md:rounded-xl md:border">
      <ul className="flex md:flex-col md:py-2">
        {items.map((i) => (
          <li key={i.href} className="shrink-0">
            <Link
              href={i.href}
              aria-current={isActive(i.href) ? 'page' : undefined}
              className={`flex min-h-12 items-center justify-between gap-2 border-b-3 px-4 text-sm no-underline md:border-b-0 md:border-l-3 ${
                isActive(i.href) ? 'border-brand font-bold text-brand' : 'border-transparent text-ink'
              }`}
            >
              {i.label}
              {i.badge ? <span className="rounded bg-warning-tint px-1.5 text-xs font-bold text-warning">{i.badge}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
