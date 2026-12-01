import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { formatDate, formatTZS } from '@/lib/format';
import { StatusBadge } from '@/components/StatusBadge';
import { Empty, PageTitle } from '@/components/ui';

export const metadata = { title: 'Orders' };

export default async function OrdersPage() {
  const { t, locale } = await getT();
  const { supabase, user } = await requireUser('/account/orders');
  const { data: orders } = await supabase
    .from('orders')
    .select('id, order_number, status, total_tzs, created_at, order_items(id)')
    .eq('buyer_id', user.id)
    .order('created_at', { ascending: false })
    .limit(100);

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle>{t('account.orders')}</PageTitle>
      {(orders ?? []).length === 0 ? (
        <Empty title={t('account.noOrders')} />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
          {orders!.map((o) => (
            <li key={o.id}>
              <Link href={`/account/orders/${o.id}`} className="flex flex-col gap-1 px-4 py-3 text-ink no-underline">
                <span className="flex justify-between font-bold"><span>{t('account.orderNumber', { n: o.order_number })}</span><span>{formatTZS(o.total_tzs)}</span></span>
                <span className="flex items-center justify-between text-sm text-slate">
                  {t('account.itemsCount', { n: o.order_items?.length ?? 0 })} · {formatDate(o.created_at, locale)}
                  <StatusBadge status={o.status} label={t(`ostatus.${o.status as 'paid'}`)} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
