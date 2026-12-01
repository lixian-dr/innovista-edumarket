'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Icon } from './ui';

type Item = { href: string; label: string; icon: 'home' | 'grid' | 'cart' | 'download' | 'user' };

/** Mobile bottom navigation: five destinations, icon plus label, 64 px. */
export function BottomNav({ labels, ariaLabel }: { labels: Record<'home' | 'browse' | 'cart' | 'library' | 'account', string>; ariaLabel: string }) {
  const path = usePathname();
  const items: Item[] = [
    { href: '/', label: labels.home, icon: 'home' },
    { href: '/search', label: labels.browse, icon: 'grid' },
    { href: '/cart', label: labels.cart, icon: 'cart' },
    { href: '/account/library', label: labels.library, icon: 'download' },
    { href: '/account', label: labels.account, icon: 'user' },
  ];
  const active = (href: string) =>
    href === '/' ? path === '/' : href === '/account' ? path === '/account' || (path.startsWith('/account/') && !path.startsWith('/account/library')) : path.startsWith(href);

  return (
    <nav aria-label={ariaLabel} className="fixed inset-x-0 bottom-0 z-30 grid h-16 grid-cols-5 border-t border-line bg-white md:hidden">
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={active(item.href) ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-0.5 text-xs no-underline ${active(item.href) ? 'font-bold text-brand' : 'text-slate'}`}
        >
          <Icon name={item.icon} />
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
