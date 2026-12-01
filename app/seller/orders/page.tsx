import { requireSeller } from '@/lib/seller';
import { getT } from '@/lib/i18n/server';
import { formatDate } from '@/lib/format';
import { displayMsisdn } from '@/lib/phone';
import { ActionForm, SubmitButton } from '@/components/forms';
import { StatusBadge } from '@/components/StatusBadge';
import { Card, Empty, Field, Notice, PageTitle, inputClass } from '@/components/ui';
import { updateShipment } from '../actions';

const NEXT: Record<string, 'packed' | 'dispatched' | 'delivered' | null> = { pending: 'packed', packed: 'dispatched', dispatched: 'delivered', delivered: null, returned: null };

export default async function SellerOrdersPage() {
  const { t, locale } = await getT();
  const { supabase, seller } = await requireSeller();
  const { data: shipments } = await supabase
    .from('shipments')
    .select('id, order_id, status, carrier, tracking_ref, created_at, orders!inner(order_number, status, delivery_address, paid_at)')
    .eq('seller_id', seller.id)
    .in('orders.status', ['paid', 'fulfilled', 'partially_refunded', 'refunded'])
    .order('created_at', { ascending: false })
    .limit(100);
  const orderIds = [...new Set((shipments ?? []).map((s) => s.order_id))];
  const { data: items } = orderIds.length
    ? await supabase.from('order_items').select('order_id, title_snapshot, quantity').eq('seller_id', seller.id).eq('fulfilment_type', 'physical').in('order_id', orderIds)
    : { data: [] };

  type Ship = {
    id: string; order_id: string; status: string; carrier: string | null; tracking_ref: string | null; created_at: string;
    orders: { order_number: number; status: string; delivery_address: Record<string, string> | null; paid_at: string | null };
  };
  const labelFor = { packed: t('so.markPacked'), dispatched: t('so.markDispatched'), delivered: t('so.markDelivered') };

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t('so.title')}</PageTitle>
      <Notice>{t('so.digitalNote')}</Notice>
      {(shipments ?? []).length === 0 ? <Empty title={t('so.empty')} /> : null}
      {((shipments ?? []) as unknown as Ship[]).map((s) => {
        const a = s.orders.delivery_address ?? {};
        const next = ['paid', 'partially_refunded'].includes(s.orders.status) ? NEXT[s.status] : null;
        return (
          <Card key={s.id} className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <strong>{t('account.orderNumber', { n: s.orders.order_number })}</strong>
              <StatusBadge status={s.status} label={t(`shipment.${s.status as 'pending'}`)} />
            </div>
            <ul className="text-sm">
              {(items ?? []).filter((i) => i.order_id === s.order_id).map((i, n) => <li key={n}>{i.title_snapshot} × {i.quantity}</li>)}
            </ul>
            <div className="rounded-lg bg-surface p-3 text-sm leading-6">
              <strong>{t('so.shipTo')}</strong><br />
              {a.recipient_name} · {displayMsisdn(a.phone)}<br />
              {[a.street, a.ward, a.district, a.region].filter(Boolean).join(', ')}{a.landmark ? ` (${a.landmark})` : ''}
              <br /><span className="text-slate">{formatDate(s.orders.paid_at, locale)}</span>
            </div>
            {s.tracking_ref ? <p className="text-sm">{t('order.tracking', { carrier: s.carrier ?? '', ref: s.tracking_ref })}</p> : null}
            {next ? (
              <ActionForm action={updateShipment} className="flex flex-col gap-3">
                <input type="hidden" name="shipmentId" value={s.id} />
                <input type="hidden" name="status" value={next} />
                {next === 'dispatched' ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    <Field label={t('so.carrier')} name={`carrier-${s.id}`}><input id={`carrier-${s.id}`} name="carrier" className={inputClass} /></Field>
                    <Field label={t('so.trackingRef')} name={`ref-${s.id}`}><input id={`ref-${s.id}`} name="trackingRef" className={inputClass} /></Field>
                  </div>
                ) : null}
                <SubmitButton pendingLabel={t('common.working')} small>{labelFor[next]}</SubmitButton>
              </ActionForm>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}
