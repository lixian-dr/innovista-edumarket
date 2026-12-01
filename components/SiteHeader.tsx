import Link from 'next/link';
import { headers } from 'next/headers';
import { getViewer } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { setLocale } from '@/app/actions';
import { Icon } from './ui';

export async function SiteHeader() {
  const { t, locale } = await getT();
  const { supabase, user, roles } = await getViewer();

  let cartCount = 0;
  if (user) {
    const { data: cart } = await supabase.from('carts').select('id').eq('user_id', user.id).maybeSingle();
    if (cart) {
      const { count } = await supabase.from('cart_items').select('id', { count: 'exact', head: true }).eq('cart_id', cart.id);
      cartCount = count ?? 0;
    }
  }
  const back = (await headers()).get('x-pathname') ?? '/';

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:rounded focus:bg-white focus:p-2">
        {t('nav.skip')}
      </a>
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-3 md:h-16 md:gap-6 md:px-6">
        <Link href="/" className="font-heading text-base font-bold text-brand no-underline md:text-lg">
          Innovista <span className="text-ink">EduMarket</span>
        </Link>

        <form action="/search" className="hidden flex-1 md:block" role="search">
          <label htmlFor="q-desktop" className="sr-only">
            {t('search.label')}
          </label>
          <div className="flex h-11 items-center gap-2 rounded-lg border border-slate px-3 text-slate">
            <Icon name="search" className="h-5 w-5" />
            <input id="q-desktop" name="q" placeholder={t('search.placeholder')} className="min-w-0 flex-1 border-0 bg-transparent text-ink outline-none" />
          </div>
        </form>

        <nav aria-label={t('nav.primary')} className="ml-auto hidden items-center gap-5 text-sm font-bold md:flex">
          <Link href="/search" className="no-underline">{t('nav.browse')}</Link>
          {roles.has('seller') ? (
            <Link href="/seller" className="no-underline">{t('nav.seller')}</Link>
          ) : (
            <Link href="/sell" className="no-underline">{t('nav.sell')}</Link>
          )}
          {roles.has('admin') ? <Link href="/admin" className="no-underline">{t('nav.admin')}</Link> : null}
          {user ? (
            <Link href="/account" className="no-underline">{t('nav.account')}</Link>
          ) : (
            <Link href="/auth/sign-in" className="no-underline">{t('nav.signIn')}</Link>
          )}
        </nav>

        <form action={setLocale} className="ml-auto md:ml-0">
          <input type="hidden" name="back" value={back} />
          <input type="hidden" name="locale" value={locale === 'sw' ? 'en' : 'sw'} />
          <button
            type="submit"
            aria-label={`${t('lang.label')}: ${locale === 'sw' ? t('lang.sw') : t('lang.en')}`}
            className="h-11 rounded-lg border border-line px-3 text-sm font-bold"
          >
            <span className={locale === 'en' ? 'text-brand' : 'text-slate'}>EN</span>
            <span className="px-1 text-line">|</span>
            <span className={locale === 'sw' ? 'text-brand' : 'text-slate'}>SW</span>
          </button>
        </form>

        <Link href="/cart" aria-label={t('nav.cartCount', { n: cartCount })} className="relative flex h-11 w-11 items-center justify-center text-brand">
          <Icon name="cart" />
          {cartCount > 0 ? (
            <span className="absolute right-0.5 top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-brand px-1 text-[11px] font-bold text-white">
              {cartCount}
            </span>
          ) : null}
        </Link>
      </div>

      <form action="/search" className="border-t border-line px-3 py-2 md:hidden" role="search">
        <label htmlFor="q-mobile" className="sr-only">
          {t('search.label')}
        </label>
        <div className="flex h-12 items-center gap-2 rounded-lg border border-slate px-3 text-slate">
          <Icon name="search" className="h-5 w-5" />
          <input id="q-mobile" name="q" placeholder={t('search.placeholder')} className="min-w-0 flex-1 border-0 bg-transparent text-base text-ink outline-none" />
        </div>
      </form>
    </header>
  );
}
