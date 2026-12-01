import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { loadCart } from '@/lib/cart';
import { formatTZS } from '@/lib/format';
import { CHANNELS } from '@/lib/payments/types';
import { AddressForm } from '@/components/AddressForm';
import { ActionForm, SubmitButton } from '@/components/forms';
import { Card, Field, Icon, Notice, PageTitle, Price, Row, SectionTitle, inputClass } from '@/components/ui';
import { addAddress, placeOrder } from './actions';

export const metadata = { title: 'Checkout' };

export default async function CheckoutPage() {
  const { t } = await getT();
  const { supabase, user } = await requireUser('/checkout');
  const cart = await loadCart(supabase, user.id);
  if (cart.lines.length === 0 || cart.hasProblem) redirect('/cart');

  const { data: addresses } = await supabase.from('addresses').select('*').eq('user_id', user.id).order('is_default', { ascending: false }).order('created_at');
  const { data: profile } = await supabase.from('profiles').select('phone').eq('id', user.id).maybeSingle();

  // Delivery fee preview per address (the order total is recomputed in the database).
  const physicalSellers = cart.groups.filter((g) => g.physical).map((g) => g.sellerId);
  const { data: zones } = physicalSellers.length
    ? await supabase.from('delivery_zones').select('seller_id, region, fee_tzs, eta_days_min, eta_days_max').in('seller_id', physicalSellers)
    : { data: [] };
  const feeFor = (region: string): number | null => {
    let total = 0;
    for (const s of physicalSellers) {
      const z = (zones ?? []).find((x) => x.seller_id === s && x.region === region) ?? (zones ?? []).find((x) => x.seller_id === s && x.region === 'ALL');
      if (!z) return null;
      total += Number(z.fee_tzs);
    }
    return total;
  };
  const defaultAddr = addresses?.find((a) => feeFor(a.region) !== null) ?? addresses?.[0];
  const delivery = cart.hasPhysical && defaultAddr ? feeFor(defaultAddr.region) : 0;

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle>{t('checkout.title')}</PageTitle>
      <ol aria-label={t('checkout.steps')} className="mb-5 grid grid-cols-3 gap-2 text-xs md:text-sm">
        {(['checkout.stepDelivery', 'checkout.stepPayment', 'checkout.stepConfirm'] as const).map((k, i) => (
          <li key={k} aria-current={i === 1 ? 'step' : undefined} className={`flex flex-col gap-1.5 ${i < 2 ? 'font-bold text-brand' : 'text-slate'}`}>
            <span className={`h-1 rounded ${i < 2 ? 'bg-brand' : 'bg-line'}`} />
            {i + 1} {t(k)}
          </li>
        ))}
      </ol>

      {cart.hasPhysical ? (
        <Card className="mb-4">
          <SectionTitle>{t('checkout.deliverTo')}</SectionTitle>
          {(addresses ?? []).length === 0 ? <p className="mb-3 text-slate">{t('checkout.noAddress')}</p> : null}
          <details className="mt-2" open={(addresses ?? []).length === 0}>
            <summary className="flex min-h-11 cursor-pointer items-center font-bold text-brand">{t('checkout.addAddress')}</summary>
            <div className="mt-3"><AddressForm t={t} action={addAddress} /></div>
          </details>
        </Card>
      ) : (
        <div className="mb-4"><Notice>{t('checkout.digitalOnly')}</Notice></div>
      )}

      <ActionForm action={placeOrder}>
        {cart.hasPhysical && (addresses ?? []).length > 0 ? (
          <Card>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 font-bold">{t('checkout.deliverTo')}</legend>
              {addresses!.map((a) => {
                const fee = feeFor(a.region);
                return (
                  <label key={a.id} className={`flex gap-3 rounded-lg border p-3 ${fee === null ? 'border-line opacity-70' : 'border-slate'}`}>
                    <input type="radio" name="addressId" value={a.id} defaultChecked={a.id === defaultAddr?.id} disabled={fee === null} required className="mt-1" />
                    <span className="flex flex-col text-sm leading-6">
                      <strong>{a.recipient_name}</strong>
                      <span>{[a.street, a.ward, a.district, a.region].filter(Boolean).join(', ')}</span>
                      <span className={fee === null ? 'font-bold text-danger' : 'font-bold'}>
                        {fee === null ? t('checkout.notDelivered', { region: a.region }) : t('checkout.feeFor', { fee: formatTZS(fee) })}
                      </span>
                    </span>
                  </label>
                );
              })}
            </fieldset>
          </Card>
        ) : null}

        <Card className="flex flex-col gap-4">
          <SectionTitle>{t('checkout.payWith')}</SectionTitle>
          <fieldset className="grid grid-cols-2 gap-2">
            <legend className="mb-2 text-sm font-bold">{t('checkout.wallet')}</legend>
            {CHANNELS.map((c, i) => (
              <label key={c.id} className="flex min-h-13 items-center gap-2.5 rounded-lg border border-slate px-3 has-checked:border-2 has-checked:border-brand has-checked:bg-brand-tint has-checked:font-bold">
                <input type="radio" name="channel" value={c.id} defaultChecked={i === 0} required />
                {c.label}
              </label>
            ))}
          </fieldset>
          <Field label={t('checkout.msisdn')} name="msisdn" help={t('checkout.msisdnHelp')}>
            <input id="msisdn" name="msisdn" required inputMode="tel" autoComplete="tel" placeholder="0712 345 678" defaultValue={profile?.phone ?? ''} className={inputClass} />
          </Field>
        </Card>

        <Card className="flex flex-col gap-2.5">
          <SectionTitle action={<Link href="/cart" className="text-sm font-bold">{t('checkout.editCart')}</Link>}>{t('checkout.summary')}</SectionTitle>
          {cart.lines.map((l) => (
            <Row key={l.id} label={`${l.title}${l.optionLabel ? ` (${l.optionLabel})` : ''}${l.quantity > 1 ? ` × ${l.quantity}` : ''}`} value={<span className="whitespace-nowrap">{formatTZS(l.lineTotal)}</span>} />
          ))}
          <hr className="border-line" />
          <Row label={t('cart.subtotal')} value={formatTZS(cart.subtotal)} />
          {cart.hasPhysical ? <Row label={t('checkout.delivery')} value={delivery === null ? '—' : formatTZS(delivery)} /> : null}
          <hr className="border-line" />
          <Row label={<strong>{t('checkout.totalToPay')}</strong>} value={<Price amount={cart.subtotal + (delivery ?? 0)} className="text-2xl" />} />
        </Card>

        <SubmitButton pendingLabel={t('common.working')} full>
          <Icon name="lock" className="h-5 w-5" /> {t('checkout.pay')}
        </SubmitButton>
        <p className="text-center text-xs leading-5 text-slate">{t('checkout.terms')}</p>
      </ActionForm>
    </div>
  );
}
