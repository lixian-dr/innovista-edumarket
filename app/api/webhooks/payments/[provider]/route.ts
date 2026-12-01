import { NextResponse } from 'next/server';
import { processWebhook } from '@/lib/payments/process';
import { getPaymentProvider, paymentStore } from '@/lib/payments/server';

export const dynamic = 'force-dynamic';

/**
 * Payment provider callback. The ONLY entry point (with reconciliation) that can mark an
 * order paid, and only after: signature check -> event logged and de-duplicated ->
 * provider status query -> amount, currency and reference matched in settle_payment().
 */
export async function POST(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider: name } = await params;
  let provider;
  try {
    provider = getPaymentProvider();
  } catch {
    return NextResponse.json({ error: 'payments_not_configured' }, { status: 503 });
  }
  if (provider.name !== name) return NextResponse.json({ error: 'unknown_provider' }, { status: 404 });

  const rawBody = await request.text();
  if (rawBody.length > 64 * 1024) return NextResponse.json({ error: 'too_large' }, { status: 413 });

  try {
    const result = await processWebhook(provider, request.headers, rawBody, paymentStore());
    return NextResponse.json({ outcome: result.outcome }, { status: result.httpStatus });
  } catch (e) {
    console.error('webhook processing failed', { provider: name, error: (e as Error).message });
    // 500 lets the provider retry; reconciliation also re-checks pending payments.
    return NextResponse.json({ error: 'processing_failed' }, { status: 500 });
  }
}
