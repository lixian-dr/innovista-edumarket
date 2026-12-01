'use server';
import { randomUUID } from 'node:crypto';
import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { isUuid, str } from '@/lib/forms';
import { processWebhook } from '@/lib/payments/process';
import { getSandboxProvider, isProductionDeployment, paymentStore } from '@/lib/payments/server';
import { createAdminClient } from '@/lib/supabase/admin';

/**
 * Plays the provider's part: records the outcome in the sandbox store, then delivers a
 * signed callback to the same processWebhook() the HTTP endpoint uses.
 */
export async function simulatePayment(fd: FormData) {
  if (isProductionDeployment()) throw new Error('Sandbox disabled in production');
  const paymentId = str(fd, 'paymentId');
  const outcome = str(fd, 'outcome');
  if (!isUuid(paymentId) || (outcome !== 'succeeded' && outcome !== 'failed')) return;

  // The buyer can only simulate their own payment (RLS on payments).
  const { supabase } = await requireUser();
  const { data: payment } = await supabase.from('payments').select('id, order_id, provider, provider_reference').eq('id', paymentId).maybeSingle();
  if (!payment || payment.provider !== 'sandbox' || !payment.provider_reference) return;

  const provider = getSandboxProvider();
  const admin = createAdminClient();
  const { data: rec } = await admin.from('sandbox_payments').select('amount_tzs, currency').eq('provider_reference', payment.provider_reference).single();
  await admin
    .from('sandbox_payments')
    .update({ status: outcome, updated_at: new Date().toISOString() })
    .eq('provider_reference', payment.provider_reference)
    .eq('status', 'pending');

  const { rawBody, headers } = provider.signCallback({
    event_id: `sbx-evt-${randomUUID()}`,
    reference: payment.provider_reference,
    status: outcome,
    amount: Number(rec?.amount_tzs ?? 0),
    currency: rec?.currency ?? 'TZS',
  });
  await processWebhook(provider, headers, rawBody, paymentStore());
  redirect(`/checkout/${payment.order_id}/pay`);
}
