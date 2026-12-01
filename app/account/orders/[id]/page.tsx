import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { formatDate, formatTZS } from '@/lib/format';
import { isUuid } from '@/lib/forms';
import { reorderToCart } from '@/app/cart/actions';
import { ActionForm, SubmitButton } from '@/components/forms';
import { StatusBadge } from '@/components/StatusBadge';
import { Card, Field, Icon, Notice, PageTitle, Row, SectionTitle, buttonClass, inputClass } from '@/components/ui';
import { confirmDelivery, requestRefund, submitReview } from '../../actions';

type Item = {
  id: string; product_id: string; seller_id: string; title_snapshot: string; fulfilment_type: 'digital' | 'physical';
  quantity: number; line_total_tzs: number;
};

export default async function OrderDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ paid?: string }> }) {
  const { id } = await params;
  const { paid } = await searchParams;
  if (!isUuid(id)) notFound();
  const { t, locale } = await getT();
  const { supabase, user } = await requireUser(`/account/orders/${id}`);

  const { data: order } = await supabase.from('orders').select('*').eq('id', id).eq('buyer_id', user.id).maybeSingle();
  if (!order) notFound();

  const [{ data: items }, { data: shipments }, { data: refunds }, { data: reviews }, { data: ents }] = await Promise.all([
    supabase.from('order_items').select('id, product_id, seller_id, title_snapshot, fulfilment_type, quantity, line_total_tzs').eq('order_id', id),
    supabase.from('shipments').select('id, seller_id, status, carrier, tracking_ref, delivery_fee_tzs').eq('order_id', id),
    supabase.from('refunds').select('order_item_id, status, created_at').eq('requested_by', user.id),
    supabase.from('reviews').select('order_item_id').eq('user_id', user.id),
    supabase.from('entitlements').select('order_item_id, product_id, revoked_at').eq('user_id', user.id),
  ]);
  const sellerIds = [...new Set((items ?? []).map((i) => i.seller_id))];
  const { data: sellers } = sellerIds.length ? await supabase.from('seller_storefronts').select('id, display_name').in('id', sellerIds) : { data: [] };
  const sellerName = (sid: string) => sellers?.find((s) => s.id === sid)?.display_name ?? '';
  const refundFor = (itemId: string) => refunds?.find((r) => r.order_item_id === itemId);
  const reviewed = new Set((reviews ?? []).map((r) => r.order_item_id));
  const activeEnt = (productId: string) => ents?.find((e) => e.product_id === productId && !e.revoked_at);

  const isPaid = ['paid', 'fulfilled', 'partially_refunded'].includes(order.status);
  const unpaid = ['payment_failed', 'expired'].includes(order.status);
  const addr = order.delivery_address as Record<string, string> | null;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <div>
        <Link href="/account/orders" className="text-sm font-bold">← {t('account.orders')}</Link>
      </div>
      <PageTitle sub={t('order.placed', { date: formatDate(order.created_at, locale) })}>
        {t('account.orderNumber', { n: order.order_number })} <StatusBadge status={order.status} label={t(`ostatus.${order.status as 'paid'}`)} />
      </PageTitle>
      {paid && isPaid ? <Notice tone="success">{t('order.paidBanner')}</Notice> : null}

      {order.status === 'awaiting_payment' ? (
        <Link href={`/checkout/${order.id}/pay`} className={buttonClass('primary', { full: true })}>{t('pay.title')}</Link>
      ) : null}
      {unpaid ? (
        <form action={reorderToCart}>
          <input type="hidden" name="orderId" value={order.id} />
          <button type="submit" className={buttonClass('primary', { full: true })}>{t('order.payAgain')}</button>
        </form>
      ) : null}

      <Card className="flex flex-col gap-4">
        <SectionTitle>{t('order.items')}</SectionTitle>
        {((items ?? []) as Item[]).map((it) => {
          const refund = refundFor(it.id);
          const ent = it.fulfilment_type === 'digital' ? activeEnt(it.product_id) : null;
          return (
            <div key={it.id} className="flex flex-col gap-2 border-b border-line pb-4 last:border-0 last:pb-0">
              <div className="flex justify-between gap-3">
                <span className="font-bold">{it.title_snapshot}{it.quantity > 1 ? ` × ${it.quantity}` : ''}</span>
                <span className="whitespace-nowrap">{formatTZS(it.line_total_tzs)}</span>
              </div>
              <span className="text-sm text-slate">{t('cart.soldBy', { name: sellerName(it.seller_id) })}</span>
              {ent && isPaid ? (
                <a href={`/api/downloads/${it.product_id}`} className={buttonClass('primary', { small: true })}>
                  <Icon name="download" className="h-5 w-5" /> {t('common.download')}
                </a>
              ) : null}
              {refund ? <StatusBadge status={refund.status} label={t(`refund.${refund.status as 'requested'}`)} /> : null}

              {isPaid && !reviewed.has(it.id) ? (
                <details>
                  <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold text-brand">{t('order.writeReview')}</summary>
                  <ActionForm action={submitReview} className="mt-2 flex flex-col gap-3">
                    <input type="hidden" name="orderItemId" value={it.id} />
                    <input type="hidden" name="productId" value={it.product_id} />
                    <input type="hidden" name="orderId" value={order.id} />
                    <fieldset className="flex gap-2">
                      <legend className="mb-1 text-sm font-bold">{t('order.rating')}</legend>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <label key={n} className="flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border border-slate px-2 has-checked:border-brand has-checked:bg-brand-tint">
                          <input type="radio" name="rating" value={n} required className="sr-only" />
                          <span aria-hidden="true">{n}★</span>
                          <span className="sr-only">{t('product.ratingOutOf', { n })}</span>
                        </label>
                      ))}
                    </fieldset>
                    <Field label={t('order.reviewBody')} name={`body-${it.id}`} optional optionalLabel={t('common.optional')}>
                      <textarea id={`body-${it.id}`} name="body" rows={3} maxLength={2000} className={`${inputClass} py-3`} />
                    </Field>
                    <SubmitButton pendingLabel={t('common.working')} variant="secondary" small>{t('order.submitReview')}</SubmitButton>
                  </ActionForm>
                </details>
              ) : isPaid ? <span className="text-sm text-slate">{t('order.reviewed')}</span> : null}

              {isPaid && !refund ? (
                <details>
                  <summary className="flex min-h-11 cursor-pointer items-center text-sm text-slate">{t('order.requestRefund')}</summary>
                  <ActionForm action={requestRefund} className="mt-2 flex flex-col gap-3">
                    <input type="hidden" name="orderItemId" value={it.id} />
                    <input type="hidden" name="orderId" value={order.id} />
                    <Field label={t('order.refundReason')} name={`reason-${it.id}`}>
                      <textarea id={`reason-${it.id}`} name="reason" rows={3} required minLength={5} maxLength={1000} className={`${inputClass} py-3`} />
                    </Field>
                    <SubmitButton pendingLabel={t('common.working')} variant="danger" small>{t('order.requestRefund')}</SubmitButton>
                  </ActionForm>
                </details>
              ) : null}
            </div>
          );
        })}
        <hr className="border-line" />
        <Row label={t('cart.subtotal')} value={formatTZS(order.subtotal_tzs)} />
        {Number(order.delivery_fee_tzs) > 0 ? <Row label={t('checkout.delivery')} value={formatTZS(order.delivery_fee_tzs)} /> : null}
        <Row label={t('common.total')} value={formatTZS(order.total_tzs)} strong />
      </Card>

      {(shipments ?? []).length > 0 ? (
        <Card className="flex flex-col gap-4">
          {addr ? (
            <div className="text-sm leading-6">
              <strong>{t('order.deliverTo')}</strong>
              <br />
              {addr.recipient_name}, {[addr.street, addr.ward, addr.district, addr.region].filter(Boolean).join(', ')}
            </div>
          ) : null}
          {shipments!.map((s) => (
            <div key={s.id} className="flex flex-col gap-2 rounded-lg bg-surface p-3">
              <div className="flex items-center justify-between gap-2">
                <strong className="text-sm">{t('order.deliveryFrom', { name: sellerName(s.seller_id) })}</strong>
                <StatusBadge status={s.status} label={t(`shipment.${s.status as 'pending'}`)} />
              </div>
              {s.tracking_ref ? <span className="text-sm text-slate">{t('order.tracking', { carrier: s.carrier ?? '', ref: s.tracking_ref })}</span> : null}
              {isPaid && (s.status === 'packed' || s.status === 'dispatched') ? (
                <form action={confirmDelivery}>
                  <input type="hidden" name="shipmentId" value={s.id} />
                  <input type="hidden" name="orderId" value={order.id} />
                  <button type="submit" className={buttonClass('primary', { small: true, full: true })}>{t('order.confirmDelivery')}</button>
                </form>
              ) : null}
            </div>
          ))}
        </Card>
      ) : null}
    </div>
  );
}
