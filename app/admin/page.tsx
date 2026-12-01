import Link from 'next/link';
import { requireRole } from '@/lib/auth';
import { formatTZS } from '@/lib/format';
import { Card, Notice, PageTitle, SectionTitle } from '@/components/ui';

export default async function AdminOverview() {
  const { supabase } = await requireRole('admin', '/admin');
  const since30 = new Date(Date.now() - 30 * 86400_000).toISOString();
  const [orders, items, sellers, review, commission] = await Promise.all([
    supabase.from('orders').select('status, total_tzs').gte('created_at', since30),
    supabase.from('order_items').select('commission_tzs, fulfilment_type, line_total_tzs, orders!inner(status)').in('orders.status', ['paid', 'fulfilled', 'partially_refunded']).gte('created_at', since30),
    supabase.from('seller_profiles').select('seller_type').eq('status', 'approved'),
    supabase.from('payments').select('id', { count: 'exact', head: true }).eq('status', 'under_review'),
    supabase.from('commission_rules').select('id', { count: 'exact', head: true }),
  ]);
  const paid = (orders.data ?? []).filter((o) => ['paid', 'fulfilled', 'partially_refunded'].includes(o.status));
  const gmv = paid.reduce((s, o) => s + Number(o.total_tzs), 0);
  const failed = (orders.data ?? []).filter((o) => o.status === 'payment_failed').length;
  const expired = (orders.data ?? []).filter((o) => o.status === 'expired').length;
  const comm = (items.data ?? []).reduce((s, i) => s + Number(i.commission_tzs), 0);
  const byDivision = { digital: 0, physical: 0 };
  (items.data ?? []).forEach((i) => (byDivision[i.fulfilment_type as 'digital' | 'physical'] += Number(i.line_total_tzs)));
  const individual = (sellers.data ?? []).filter((s) => s.seller_type === 'individual').length;

  const tile = (label: string, value: string, note?: string) => (
    <Card><p className="text-sm text-slate">{label}</p><p className="font-heading text-2xl font-bold text-brand">{value}</p>{note ? <p className="text-xs text-slate">{note}</p> : null}</Card>
  );
  const total = byDivision.digital + byDivision.physical || 1;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="Last 30 days">Admin overview</PageTitle>
      {(commission.count ?? 0) === 0 ? (
        <Notice tone="danger">Checkout is closed: no commission rate is set. <Link href="/admin/commissions">Set the commission</Link>.</Notice>
      ) : null}
      {(review.count ?? 0) > 0 ? (
        <Notice tone="danger">{review.count} payment(s) need review: the amount, reference or timing did not match. <Link href="/admin/payments?status=under_review">Open</Link></Notice>
      ) : null}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tile('Gross sales', formatTZS(gmv))}
        {tile('Paid orders', String(paid.length), `${failed} failed, ${expired} expired`)}
        {tile('Commission earned', formatTZS(comm))}
        {tile('Active sellers', String(sellers.data?.length ?? 0), `${individual} individual, ${(sellers.data?.length ?? 0) - individual} business`)}
      </div>
      <Card>
        <SectionTitle>Sales by fulfilment type</SectionTitle>
        {(['digital', 'physical'] as const).map((k) => (
          <div key={k} className="mb-3">
            <div className="flex justify-between text-sm"><span>{k === 'digital' ? 'Digital resources' : 'Physical items'}</span><strong>{formatTZS(byDivision[k])}</strong></div>
            <div className="mt-1 h-3 rounded-full bg-line"><div className="h-3 rounded-full bg-brand" style={{ width: `${(byDivision[k] / total) * 100}%` }} /></div>
          </div>
        ))}
      </Card>
    </div>
  );
}
