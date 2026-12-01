import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { SandboxProvider, type SandboxRecord, type SandboxStore } from './sandbox';
import type { PaymentStore } from './process';
import type { PaymentProvider } from './types';

function sandboxStore(): SandboxStore {
  const db = createAdminClient();
  return {
    async create(r: SandboxRecord) {
      const { error } = await db.from('sandbox_payments').insert({
        provider_reference: r.providerReference,
        payment_id: r.paymentId,
        amount_tzs: r.amountTzs,
        currency: r.currency,
        msisdn: r.msisdn,
        status: r.status,
      });
      if (error) throw new Error(error.message);
    },
    async get(ref: string) {
      const { data, error } = await db.from('sandbox_payments').select('*').eq('provider_reference', ref).maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      return {
        providerReference: data.provider_reference,
        paymentId: data.payment_id,
        amountTzs: Number(data.amount_tzs),
        currency: data.currency,
        msisdn: data.msisdn,
        status: data.status,
      };
    },
    async setStatus(ref, status) {
      const { error } = await db
        .from('sandbox_payments')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('provider_reference', ref)
        .eq('status', 'pending');
      if (error) throw new Error(error.message);
    },
  };
}

/** True only for Vercel's production environment. */
export function isProductionDeployment(): boolean {
  return process.env.VERCEL_ENV === 'production';
}

/**
 * The sandbox is refused on the production deployment unless ALLOW_SANDBOX_PAYMENTS=true.
 * That flag exists only for the pre-launch period, while the site is tested on its production
 * URL with no real customers. Remove it when a real provider is configured.
 */
export function sandboxBlocked(): boolean {
  return isProductionDeployment() && process.env.ALLOW_SANDBOX_PAYMENTS !== 'true';
}

/** The configured provider. Refuses the sandbox in production so test payments can never go live. */
export function getPaymentProvider(): PaymentProvider {
  const name = process.env.PAYMENTS_PROVIDER ?? 'sandbox';
  if (name === 'sandbox') {
    if (sandboxBlocked()) {
      throw new Error('The sandbox payment provider is disabled in production. Configure a real provider.');
    }
    return new SandboxProvider(process.env.SANDBOX_WEBHOOK_SECRET ?? '', sandboxStore());
  }
  // Add the real aggregator adapter here once Innovista Prime has an account and its API documentation.
  throw new Error(`Payment provider "${name}" is not implemented. See docs/payments.md.`);
}

export function getSandboxProvider(): SandboxProvider {
  const p = getPaymentProvider();
  if (!(p instanceof SandboxProvider)) throw new Error('Sandbox is not the active provider');
  return p;
}

export function paymentStore(): PaymentStore {
  const db = createAdminClient();
  return {
    async recordEvent(e) {
      const { error } = await db.from('payment_events').insert({
        provider: e.provider,
        provider_event_id: e.eventId,
        source: e.source,
        signature_valid: e.signatureValid,
        payload: e.payload ?? {},
        payment_id: e.paymentId,
      });
      if (error) {
        if (error.code === '23505') return 'duplicate';
        throw new Error(error.message);
      }
      return 'recorded';
    },
    async findPaymentByReference(provider, ref) {
      const { data, error } = await db
        .from('payments')
        .select('id, status, provider_reference')
        .eq('provider', provider)
        .eq('provider_reference', ref)
        .maybeSingle();
      if (error) throw new Error(error.message);
      return data ? { id: data.id, status: data.status, providerReference: data.provider_reference } : null;
    },
    async settle(paymentId, ref, amount, currency) {
      const { data, error } = await db.rpc('settle_payment', {
        p_payment_id: paymentId,
        p_provider_reference: ref,
        p_amount_tzs: amount,
        p_currency: currency,
      });
      if (error) throw new Error(error.message);
      return String(data);
    },
    async fail(paymentId, reason) {
      const { data, error } = await db.rpc('fail_payment', { p_payment_id: paymentId, p_reason: reason });
      if (error) throw new Error(error.message);
      return String(data);
    },
  };
}
