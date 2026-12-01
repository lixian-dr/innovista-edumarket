import Link from 'next/link';
import { getViewer } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { loadCart } from '@/lib/cart';
import { publicUrl, BUCKETS } from '@/lib/storage';
import { removeCartItem, updateCartItem } from './actions';
import { ButtonLink, Card, Empty, Icon, Notice, PageTitle, Price, Row, buttonClass } from '@/components/ui';

export const metadata = { title: 'Cart' };

export default async function CartPage() {
  const { t } = await getT();
  const { supabase, user } = await getViewer();
  if (!user) {
    return (
      <div className="mx-auto max-w-xl">
        <PageTitle>{t('cart.title')}</PageTitle>
        <Empty title={t('cart.empty')} body={t('cart.emptyBody')} action={<ButtonLink href="/auth/sign-in?next=/cart">{t('nav.signIn')}</ButtonLink>} />
      </div>
    );
  }
  const cart = await loadCart(supabase, user.id);
  if (cart.lines.length === 0) {
    return (
      <div className="mx-auto max-w-xl">
        <PageTitle>{t('cart.title')}</PageTitle>
        <Empty title={t('cart.empty')} body={t('cart.emptyBody')} action={<ButtonLink href="/search">{t('home.heroCta')}</ButtonLink>} />
      </div>
    );
  }
  const digitalCount = cart.lines.filter((l) => l.division === 'digital').length;
  const physicalQty = cart.lines.filter((l) => l.division !== 'digital').reduce((s, l) => s + l.quantity, 0);

  return (
    <div className="md:grid md:grid-cols-[1fr_340px] md:gap-6">
      <div className="flex flex-col gap-4">
        <PageTitle>{t('cart.title')}</PageTitle>
        {cart.groups.map((g) => (
          <section key={g.sellerId} className="overflow-hidden rounded-xl border border-line bg-white">
            <div className="flex items-center justify-between bg-brand-tint px-4 py-3">
              <h2 className="text-sm font-bold text-brand">{t('cart.soldBy', { name: g.sellerName })}</h2>
              <span className="text-xs font-bold text-brand">{g.physical ? t('cart.delivery') : t('cart.instant')}</span>
            </div>
            <ul className="divide-y divide-line">
              {g.lines.map((l) => (
                <li key={l.id} className="flex gap-3 p-4">
                  <Link href={`/p/${l.slug}`} className="flex h-18 w-18 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-brand-tint text-brand">
                    {l.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={publicUrl(BUCKETS.images, l.image)} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <Icon name={l.division === 'digital' ? 'file' : 'box'} />
                    )}
                  </Link>
                  <div className="flex flex-1 flex-col gap-1">
                    <Link href={`/p/${l.slug}`} className="font-bold text-ink no-underline">{l.title}</Link>
                    {l.optionLabel ? <span className="text-sm text-slate">{l.optionLabel}</span> : null}
                    {l.problem === 'unavailable' ? <span className="text-sm font-bold text-danger">{t('cart.unavailable')}</span> : null}
                    {l.problem === 'not_enough' ? <span className="text-sm font-bold text-warning">{t('cart.notEnough', { n: l.available ?? 0 })}</span> : null}
                    {l.problem === 'owned' ? <span className="text-sm font-bold text-warning">{t('cart.owned')}</span> : null}
                    <Price amount={l.lineTotal} />
                    <div className="flex items-center justify-between gap-2">
                      {l.division !== 'digital' ? (
                        <div className="flex items-center rounded-lg border border-slate">
                          <form action={updateCartItem}>
                            <input type="hidden" name="itemId" value={l.id} />
                            <input type="hidden" name="quantity" value={l.quantity - 1} />
                            <button type="submit" aria-label={t('cart.decrease')} className="h-11 w-11 text-xl text-brand">−</button>
                          </form>
                          <span className="w-8 text-center font-bold" aria-label={t('product.quantity')}>{l.quantity}</span>
                          <form action={updateCartItem}>
                            <input type="hidden" name="itemId" value={l.id} />
                            <input type="hidden" name="quantity" value={l.quantity + 1} />
                            <button type="submit" aria-label={t('cart.increase')} className="h-11 w-11 text-xl text-brand">+</button>
                          </form>
                        </div>
                      ) : <span />}
                      <form action={removeCartItem}>
                        <input type="hidden" name="itemId" value={l.id} />
                        <button type="submit" className="min-h-11 px-1 text-sm font-bold text-danger">{t('common.remove')}</button>
                      </form>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            {g.physical ? <p className="border-t border-line px-4 py-3 text-sm text-slate">{t('cart.deliveryNote')}</p> : null}
          </section>
        ))}
      </div>

      <aside className="mt-4 md:mt-14">
        <Card className="flex flex-col gap-2.5">
          <h2 className="font-heading text-lg font-semibold">{t('cart.summary')}</h2>
          {digitalCount ? <Row label={t('cart.digitalItems', { n: digitalCount })} value={`TZS ${cart.lines.filter((l) => l.division === 'digital').reduce((s, l) => s + l.lineTotal, 0).toLocaleString('en-US')}`} /> : null}
          {physicalQty ? <Row label={t('cart.physicalItems', { n: physicalQty })} value={`TZS ${cart.lines.filter((l) => l.division !== 'digital').reduce((s, l) => s + l.lineTotal, 0).toLocaleString('en-US')}`} /> : null}
          {cart.hasPhysical ? <Row label={t('cart.delivery')} value={<span className="text-slate">{t('cart.deliveryAtCheckout')}</span>} /> : null}
          <hr className="border-line" />
          <Row label={<strong>{t('cart.subtotal')}</strong>} value={<Price amount={cart.subtotal} className="text-xl" />} />
          {cart.hasProblem ? <Notice tone="warning">{t('cart.fixFirst')}</Notice> : null}
          {cart.hasProblem ? (
            <span className={buttonClass('primary', { full: true })} aria-disabled="true" style={{ opacity: 0.5 }}>{t('cart.checkout')}</span>
          ) : (
            <ButtonLink href="/checkout" full>{t('cart.checkout')}</ButtonLink>
          )}
          <p className="flex items-center justify-center gap-1.5 text-xs text-slate"><Icon name="lock" className="h-4 w-4" />{t('cart.securePay')}</p>
        </Card>
      </aside>
    </div>
  );
}
