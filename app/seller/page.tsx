import Link from 'next/link';
import { requireSeller } from '@/lib/seller';
import { getT } from '@/lib/i18n/server';
import { formatDate, formatTZS } from '@/lib/format';
import { ButtonLink, Card, Icon, PageTitle, SectionTitle } from '@/components/ui';

export default async function SellerDashboard() {
  const { t, locale } = await getT();
  const { supabase, seller } = await requireSeller();
  const since30 = new Date(Date.now() - 30 * 86400_000).toISOString();

  const [balances, products, items, shipments, variants] = await Promise.all([
    supabase.rpc('seller_balances'),
    supabase.from('products').select('id, status').eq('seller_id', seller.id),
    supabase
      .from('order_items')
      .select('id, title_snapshot, quantity, line_total_tzs, seller_net_tzs, created_at, orders!inner(status)')
      .eq('seller_id', seller.id)
      .in('orders.status', ['paid', 'fulfilled', 'partially_refunded', 'refunded'])
      .gte('created_at', since30)
      .order('created_at', { ascending: false }),
    supabase.from('shipments').select('id, status, orders!inner(status)').eq('seller_id', seller.id).in('status', ['pending', 'packed']).in('orders.status', ['paid', 'partially_refunded']),
    supabase.from('product_variants').select('id, stock_qty, reserved_qty, low_stock_threshold, products!inner(seller_id)').eq('products.seller_id', seller.id),
  ]);

  const bal = (Array.isArray(balances.data) ? balances.data[0] : balances.data) ?? { available_tzs: 0, pending_tzs: 0 };
  const live = (products.data ?? []).filter((p) => p.status === 'published').length;
  const inReview = (products.data ?? []).filter((p) => p.status === 'pending_review').length;
  const rejected = (products.data ?? []).filter((p) => p.status === 'rejected').length;
  const sales = items.data ?? [];
  const sales30 = sales.reduce((s, i) => s + Number(i.line_total_tzs), 0);
  const qty30 = sales.reduce((s, i) => s + i.quantity, 0);
  const toDispatch = shipments.data?.length ?? 0;
  const lowStock = (variants.data ?? []).filter((v) => v.stock_qty - v.reserved_qty <= v.low_stock_threshold).length;

  // Last 7 days, by day in Tanzania time.
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 86400_000);
    const key = d.toLocaleDateString('en-CA', { timeZone: 'Africa/Dar_es_Salaam' });
    const label = d.toLocaleDateString(locale === 'sw' ? 'sw-TZ' : 'en-GB', { weekday: 'short', timeZone: 'Africa/Dar_es_Salaam' });
    const total = sales
      .filter((s) => new Date(s.created_at).toLocaleDateString('en-CA', { timeZone: 'Africa/Dar_es_Salaam' }) === key)
      .reduce((sum, s) => sum + Number(s.line_total_tzs), 0);
    return { key, label, total };
  });
  const max = Math.max(1, ...days.map((d) => d.total));

  const stat = (label: string, value: string, note?: string) => (
    <div className="flex flex-col gap-1 rounded-xl border border-line bg-white p-4">
      <span className="text-sm text-slate">{label}</span>
      <span className="font-heading text-xl font-bold text-brand">{value}</span>
      {note ? <span className="text-xs text-slate">{note}</span> : null}
    </div>
  );

  const actions = [
    { n: toDispatch, label: t('seller.toDispatch'), href: '/seller/orders', tone: 'bg-warning-tint text-warning' },
    { n: lowStock, label: t('seller.lowStock'), href: '/seller/products', tone: 'bg-warning-tint text-warning' },
    { n: rejected, label: t('seller.rejectedProducts'), href: '/seller/products', tone: 'bg-danger-tint text-danger' },
  ].filter((a) => a.n > 0);

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t('seller.title')}</PageTitle>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stat(t('seller.available'), formatTZS(bal.available_tzs), `${t('seller.pendingBalance')}: ${formatTZS(bal.pending_tzs)}`)}
        {stat(t('seller.sales30'), formatTZS(sales30))}
        {stat(t('seller.orders30'), String(qty30))}
        {stat(t('seller.live'), String(live), inReview ? t('seller.inReview', { n: inReview }) : undefined)}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <ButtonLink href="/seller/products/new">{t('seller.addProduct')}</ButtonLink>
        <ButtonLink href="/seller/earnings" variant="secondary">{t('seller.requestPayout')}</ButtonLink>
      </div>

      <Card className="p-0">
        <h2 className="px-4 pb-2 pt-4 font-heading text-lg font-semibold">{t('seller.needsAction')}</h2>
        {actions.length === 0 ? <p className="px-4 pb-4 text-slate">{t('seller.nothingToDo')}</p> : (
          <ul>
            {actions.map((a) => (
              <li key={a.label}>
                <Link href={a.href} className="flex min-h-14 items-center gap-3 border-t border-line px-4 text-ink no-underline">
                  <span className={`rounded px-2 py-1 text-xs font-bold ${a.tone}`}>{a.n}</span>
                  <span className="flex-1">{a.label}</span>
                  <Icon name="chevron" className="h-5 w-5 text-slate" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <SectionTitle>{t('seller.salesByDay')}</SectionTitle>
        <div role="img" aria-label={days.map((d) => `${d.label}: ${formatTZS(d.total)}`).join(', ')} className="grid h-40 grid-cols-7 items-end gap-2">
          {days.map((d) => (
            <div key={d.key} className="flex h-full flex-col items-center justify-end gap-1">
              <span className="text-[11px] text-ink">{d.total ? Math.round(d.total / 1000) + 'k' : ''}</span>
              <span className={`w-full rounded-t ${d.total === max && d.total > 0 ? 'bg-brand' : 'bg-brand-mid'}`} style={{ height: `${Math.max(2, (d.total / max) * 100)}px` }} />
              <span className="text-xs text-slate">{d.label}</span>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-0">
        <h2 className="px-4 pb-2 pt-4 font-heading text-lg font-semibold">{t('seller.recentSales')}</h2>
        {sales.length === 0 ? <p className="px-4 pb-4 text-slate">{t('seller.noSales')}</p> : (
          <ul>
            {sales.slice(0, 8).map((s) => (
              <li key={s.id} className="flex justify-between gap-3 border-t border-line px-4 py-3 text-sm">
                <span><strong>{s.title_snapshot}</strong>{s.quantity > 1 ? ` × ${s.quantity}` : ''}<br /><span className="text-slate">{formatDate(s.created_at, locale)}</span></span>
                <span className="whitespace-nowrap font-bold">{formatTZS(s.line_total_tzs)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
