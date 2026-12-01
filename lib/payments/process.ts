import { sha256Hex } from './signature';
import type { PaymentProvider } from './types';

/** Database operations the payment flow needs. Implemented with the service-role client. */
export interface PaymentStore {
  recordEvent(e: {
    provider: string;
    eventId: string;
    source: 'webhook' | 'status_query';
    signatureValid: boolean;
    payload: unknown;
    paymentId: string | null;
  }): Promise<'recorded' | 'duplicate'>;
  findPaymentByReference(provider: string, providerReference: string): Promise<StoredPayment | null>;
  settle(paymentId: string, providerReference: string, amountTzs: number, currency: string): Promise<string>;
  fail(paymentId: string, reason: string): Promise<string>;
}

export interface StoredPayment {
  id: string;
  status: string;
  providerReference: string | null;
}

const OPEN = new Set(['initiated', 'pending']);

/**
 * Asks the provider what happened and applies it. Never trusts a callback's own claim:
 * only the provider's status API can settle an order. Safe to call repeatedly.
 */
export async function reconcilePayment(
  provider: PaymentProvider,
  payment: StoredPayment,
  store: PaymentStore,
): Promise<string> {
  if (!payment.providerReference) return 'no_reference';
  if (!OPEN.has(payment.status)) return 'already_final';
  const confirmed = await provider.queryStatus(payment.providerReference);
  if (confirmed.status === 'succeeded') {
    return store.settle(payment.id, payment.providerReference, confirmed.amountTzs, confirmed.currency);
  }
  if (confirmed.status === 'failed') {
    return store.fail(payment.id, confirmed.failureReason ?? 'declined');
  }
  return 'pending';
}

export interface WebhookResult {
  httpStatus: number;
  outcome: string;
}

/** Handles one provider callback end to end. */
export async function processWebhook(
  provider: PaymentProvider,
  headers: Headers,
  rawBody: string,
  store: PaymentStore,
): Promise<WebhookResult> {
  const event = await provider.verifyWebhook(headers, rawBody);
  if (!event) {
    await store.recordEvent({
      provider: provider.name,
      eventId: `invalid-${sha256Hex(rawBody)}`,
      source: 'webhook',
      signatureValid: false,
      payload: { body: rawBody.slice(0, 2000) },
      paymentId: null,
    });
    return { httpStatus: 401, outcome: 'invalid_signature' };
  }

  const payment = await store.findPaymentByReference(provider.name, event.providerReference);
  await store.recordEvent({
    provider: provider.name,
    eventId: event.eventId,
    source: 'webhook',
    signatureValid: true,
    payload: event.payload,
    paymentId: payment?.id ?? null,
  });

  // Unknown reference: possibly a callback that beat our own write of the reference.
  // The reconciliation job will pick the payment up, so acknowledge without acting.
  if (!payment) return { httpStatus: 202, outcome: 'unknown_reference' };

  // Duplicates still reconcile: settlement is idempotent, and a retry may follow a crash.
  const outcome = await reconcilePayment(provider, payment, store);
  return { httpStatus: 200, outcome };
}
