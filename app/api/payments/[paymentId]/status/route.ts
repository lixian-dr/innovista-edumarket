import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { isUuid } from '@/lib/forms';
import { reconcilePayment } from '@/lib/payments/process';
import { getPaymentProvider, paymentStore } from '@/lib/payments/server';

/**
 * The buyer's waiting screen polls this. RLS limits it to the buyer's own payment.
 * If a payment has been pending for a while, it asks the provider directly, so a lost
 * callback does not leave the buyer waiting.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ paymentId: string }> }) {
  const { paymentId } = await params;
  if (!isUuid(paymentId)) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorised' }, { status: 401 });

  const { data: payment } = await supabase
    .from('payments')
    .select('id, status, provider, provider_reference, created_at')
    .eq('id', paymentId)
    .maybeSingle();
  if (!payment) return NextResponse.json({ error: 'not_found' }, { status: 404 });

  let status: string = payment.status;
  const ageSeconds = (Date.now() - new Date(payment.created_at).getTime()) / 1000;
  if ((status === 'pending' || status === 'initiated') && payment.provider_reference && ageSeconds > 30) {
    try {
      const provider = getPaymentProvider();
      if (provider.name === payment.provider) {
        await reconcilePayment(provider, { id: payment.id, status, providerReference: payment.provider_reference }, paymentStore());
        const { data: fresh } = await supabase.from('payments').select('status').eq('id', paymentId).single();
        status = fresh?.status ?? status;
      }
    } catch (e) {
      console.error('status reconcile failed', { paymentId, error: (e as Error).message });
    }
  }
  return NextResponse.json({ status }, { headers: { 'Cache-Control': 'no-store' } });
}
