import Link from 'next/link';
import { requireRole } from '@/lib/auth';
import { formatDateTime, formatTZS } from '@/lib/format';
import { maskMsisdn } from '@/lib/phone';
import { createAdminClient } from '@/lib/supabase/admin';
import { StatusBadge } from '@/components/StatusBadge';
import { Card, Notice, PageTitle } from '@/components/ui';

const FILTERS = ['all', 'under_review', 'pending', 'succeeded', 'failed', 'expired'] as const;

export default async function AdminPaymentsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status: s } = await searchParams;
  const status = (FILTERS as readonly string[]).includes(s ?? '') ? s! : 'all';
  const { supabase } = await requireRole('admin', '/admin/payments');
  let q = supabase.from('payments').select('id, provider, provider_reference, msisdn, channel, amount_tzs, status, failure_reason, created_at, verified_at, orders(order_number)').order('created_at', { ascending: false }).limit(100);
  if (status !== 'all') q = q.eq('status', status);
  const { data: payments } = await q;

  // Callbacks that failed signature checks (payment_events is readable by the service role only).
  const { data: bad } = await createAdminClient().from('payment_events').select('id, provider, created_at').eq('signature_valid', false).order('created_at', { ascending: false }).limit(10);

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="Orders are marked paid only by a signed callback confirmed with the provider's status API.">Payments</PageTitle>
      {(bad ?? []).length > 0 ? <Notice tone="warning">{bad!.length} recent callback(s) failed signature verification. Latest: {formatDateTime(bad![0].created_at)}.</Notice> : null}
      <Notice>Under review means money may have arrived but the amount, reference or timing did not match. Check with the provider, then refund the buyer or fulfil the order manually.</Notice>
      <nav className="flex gap-2 overflow-x-auto">
        {FILTERS.map((f) => (
          <Link key={f} href={`/admin/payments?status=${f}`} aria-current={f === status ? 'page' : undefined}
            className={`flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm no-underline ${f === status ? 'border-brand bg-brand font-bold text-white' : 'border-slate text-ink'}`}>
            {f.replace('_', ' ')}
          </Link>
        ))}
      </nav>
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="text-left text-xs text-slate">
            <tr>
              <th scope="col" className="px-4 py-2">Order</th><th scope="col" className="px-2 py-2">When</th><th scope="col" className="px-2 py-2">Wallet</th>
              <th scope="col" className="px-2 py-2">Reference</th><th scope="col" className="px-2 py-2 text-right">Amount</th><th scope="col" className="px-4 py-2">Status</th>
            </tr>
          </thead>
          <tbody>
            {(payments ?? []).map((p) => (
              <tr key={p.id} className="border-t border-line align-top">
                <td className="px-4 py-2 font-bold">#{(p.orders as { order_number?: number } | null)?.order_number}</td>
                <td className="px-2 py-2 whitespace-nowrap">{formatDateTime(p.created_at)}</td>
                <td className="px-2 py-2">{p.channel} · {maskMsisdn(p.msisdn)}<br /><span className="text-xs text-slate">{p.provider}</span></td>
                <td className="px-2 py-2 font-mono text-xs">{p.provider_reference ?? '—'}</td>
                <td className="px-2 py-2 text-right whitespace-nowrap">{formatTZS(p.amount_tzs)}</td>
                <td className="px-4 py-2"><StatusBadge status={p.status} />{p.failure_reason ? <div className="text-xs text-slate">{p.failure_reason}</div> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
