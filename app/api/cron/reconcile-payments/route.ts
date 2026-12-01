import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isCronAuthorised } from '@/lib/cron';
import { reconcilePayment } from '@/lib/payments/process';
import { getPaymentProvider, paymentStore } from '@/lib/payments/server';

export const dynamic = 'force-dynamic';

/** Re-asks the provider about payments still pending after two minutes (covers lost callbacks). */
export async function GET(request: Request) {
  if (!isCronAuthorised(request)) return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  const provider = getPaymentProvider();
  const db = createAdminClient();
  const cutoff = new Date(Date.now() - 2 * 60_000).toISOString();
  const { data: pending, error } = await db
    .from('payments')
    .select('id, status, provider_reference')
    .eq('provider', provider.name)
    .in('status', ['pending', 'expired'])
    .not('provider_reference', 'is', null)
    .lt('created_at', cutoff)
    .gt('created_at', new Date(Date.now() - 48 * 3600_000).toISOString())
    .limit(50);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const store = paymentStore();
  const results: Record<string, string> = {};
  for (const p of pending ?? []) {
    try {
      // Expired payments are checked too: money that arrives late is flagged for review.
      const status = p.status === 'expired' ? 'pending' : p.status;
      results[p.id] = await reconcilePayment(provider, { id: p.id, status, providerReference: p.provider_reference }, store);
    } catch (e) {
      results[p.id] = `error: ${(e as Error).message}`;
    }
  }
  return NextResponse.json({ checked: Object.keys(results).length, results });
}
