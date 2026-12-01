import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { formatDate, formatTZS } from '@/lib/format';
import { signOut } from '@/app/actions';
import { ActionForm, SubmitButton } from '@/components/forms';
import { StatusBadge } from '@/components/StatusBadge';
import { Card, Field, Icon, SectionTitle, buttonClass, inputClass } from '@/components/ui';
import { updateProfile } from './actions';

export const metadata = { title: 'My account' };

export default async function AccountPage() {
  const { t, locale } = await getT();
  const { supabase, user, roles } = await requireUser('/account');
  const [{ data: profile }, { data: orders }, { data: seller }] = await Promise.all([
    supabase.from('profiles').select('full_name, phone, locale, email').eq('id', user.id).single(),
    supabase.from('orders').select('id, order_number, status, total_tzs, created_at').eq('buyer_id', user.id).order('created_at', { ascending: false }).limit(5),
    supabase.from('seller_profiles').select('status').eq('user_id', user.id).maybeSingle(),
  ]);
  const name = profile?.full_name?.split(' ')[0] || user.email || '';

  const links = [
    { href: '/account/orders', label: t('account.orders') },
    { href: '/account/library', label: t('account.library') },
    { href: '/account/wishlist', label: t('account.wishlist') },
    { href: '/account/addresses', label: t('account.addresses') },
  ];

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-brand font-heading font-bold text-white">{name.slice(0, 2).toUpperCase()}</span>
        <div>
          <h1 className="font-heading text-xl font-bold">{t('account.greeting', { name })}</h1>
          <p className="text-sm text-slate">{t('account.subtitle')}</p>
        </div>
      </div>

      <Card className="p-0">
        <SectionTitle action={<Link href="/account/orders" className="pr-4 text-sm font-bold">{t('common.seeAll')}</Link>}>
          <span className="block px-4 pt-3">{t('account.orders')}</span>
        </SectionTitle>
        {(orders ?? []).length === 0 ? (
          <p className="px-4 pb-4 text-slate">{t('account.noOrders')}</p>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {orders!.map((o) => (
              <li key={o.id}>
                <Link href={`/account/orders/${o.id}`} className="flex flex-col gap-1 px-4 py-3 text-ink no-underline">
                  <span className="flex justify-between font-bold"><span>{t('account.orderNumber', { n: o.order_number })}</span><span>{formatTZS(o.total_tzs)}</span></span>
                  <span className="flex items-center justify-between text-sm text-slate">
                    {formatDate(o.created_at, locale)}
                    <StatusBadge status={o.status} label={t(`ostatus.${o.status as 'paid'}`)} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <nav className="flex flex-col overflow-hidden rounded-xl border border-line bg-white" aria-label={t('account.title')}>
        {links.map((l) => (
          <Link key={l.href} href={l.href} className="flex min-h-13 items-center justify-between border-b border-line px-4 text-ink no-underline last:border-0">
            {l.label}
            <Icon name="chevron" className="h-5 w-5 text-slate" />
          </Link>
        ))}
        {roles.has('seller') ? (
          <Link href="/seller" className="flex min-h-13 items-center justify-between px-4 font-bold no-underline">{t('nav.seller')}<Icon name="chevron" className="h-5 w-5" /></Link>
        ) : (
          <Link href={seller ? '/sell/apply' : '/sell'} className="flex min-h-13 items-center justify-between px-4 font-bold no-underline">{t('account.startSelling')}<Icon name="chevron" className="h-5 w-5" /></Link>
        )}
        {roles.has('admin') ? (
          <Link href="/admin" className="flex min-h-13 items-center justify-between border-t border-line px-4 font-bold no-underline">{t('nav.admin')}<Icon name="chevron" className="h-5 w-5" /></Link>
        ) : null}
      </nav>

      <Card>
        <SectionTitle>{t('account.profile')}</SectionTitle>
        <p className="mb-3 text-sm text-slate">{profile?.email}</p>
        <ActionForm action={updateProfile}>
          <Field label={t('auth.fullName')} name="fullName">
            <input id="fullName" name="fullName" defaultValue={profile?.full_name ?? ''} required className={inputClass} />
          </Field>
          <Field label={t('address.phone')} name="phone" optional optionalLabel={t('common.optional')}>
            <input id="phone" name="phone" inputMode="tel" defaultValue={profile?.phone ?? ''} className={inputClass} />
          </Field>
          <Field label={t('auth.preferredLanguage')} name="locale">
            <select id="locale" name="locale" defaultValue={profile?.locale ?? locale} className={inputClass}>
              <option value="sw">{t('lang.sw')}</option>
              <option value="en">{t('lang.en')}</option>
            </select>
          </Field>
          <SubmitButton pendingLabel={t('common.working')} variant="secondary">{t('common.save')}</SubmitButton>
        </ActionForm>
      </Card>

      <form action={signOut}>
        <button type="submit" className={buttonClass('text', { full: true })}>{t('nav.signOut')}</button>
      </form>
    </div>
  );
}
