import { randomUUID } from 'node:crypto';
import { hmacSha256Hex, safeEqualHex } from './signature';
import type { CollectionRequest, CollectionResult, PaymentProvider, ProviderStatus, VerifiedEvent } from './types';

/**
 * SANDBOX PROVIDER — moves no money.
 *
 * It behaves like a mobile money aggregator so the whole payment path can be built and
 * tested before a real provider is chosen: collection requests create a record in the
 * "provider's" store, a tester approves or declines it on /dev/sandbox-pay, and the
 * result arrives as an HMAC-signed callback that goes through the same webhook code a
 * real provider would use, followed by a status query.
 */
export const SANDBOX_SIGNATURE_HEADER = 'x-sandbox-signature';

export interface SandboxRecord {
  providerReference: string;
  paymentId: string;
  amountTzs: number;
  currency: string;
  msisdn: string;
  status: 'pending' | 'succeeded' | 'failed';
}

export interface SandboxStore {
  create(record: SandboxRecord): Promise<void>;
  get(providerReference: string): Promise<SandboxRecord | null>;
  setStatus(providerReference: string, status: 'succeeded' | 'failed'): Promise<void>;
}

export interface SandboxCallbackBody {
  event_id: string;
  reference: string;
  status: 'succeeded' | 'failed';
  amount: number;
  currency: string;
}

export class SandboxProvider implements PaymentProvider {
  readonly name = 'sandbox';
  readonly isTest = true;

  constructor(
    private readonly secret: string,
    private readonly store: SandboxStore,
  ) {
    if (!secret || secret.length < 16) throw new Error('SANDBOX_WEBHOOK_SECRET must be at least 16 characters');
  }

  async initiateCollection(req: CollectionRequest): Promise<CollectionResult> {
    const providerReference = `SBX-${randomUUID()}`;
    await this.store.create({
      providerReference,
      paymentId: req.paymentId,
      amountTzs: req.amountTzs,
      currency: req.currency,
      msisdn: req.msisdn,
      status: 'pending',
    });
    return { providerReference, status: 'pending' };
  }

  async verifyWebhook(headers: Headers, rawBody: string): Promise<VerifiedEvent | null> {
    const given = headers.get(SANDBOX_SIGNATURE_HEADER);
    if (!safeEqualHex(given, hmacSha256Hex(this.secret, rawBody))) return null;
    let body: SandboxCallbackBody;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return null;
    }
    if (typeof body?.event_id !== 'string' || typeof body?.reference !== 'string') return null;
    if (body.status !== 'succeeded' && body.status !== 'failed') return null;
    return { eventId: body.event_id, providerReference: body.reference, claimedStatus: body.status, payload: body };
  }

  async queryStatus(providerReference: string): Promise<ProviderStatus> {
    const rec = await this.store.get(providerReference);
    if (!rec) return { status: 'failed', amountTzs: 0, currency: 'TZS', failureReason: 'unknown_reference' };
    return { status: rec.status, amountTzs: rec.amountTzs, currency: rec.currency };
  }

  /** Builds the signed callback the simulator sends. */
  signCallback(body: SandboxCallbackBody): { rawBody: string; headers: Headers } {
    const rawBody = JSON.stringify(body);
    const headers = new Headers({ 'content-type': 'application/json' });
    headers.set(SANDBOX_SIGNATURE_HEADER, hmacSha256Hex(this.secret, rawBody));
    return { rawBody, headers };
  }
}
