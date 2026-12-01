import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SandboxProvider, SANDBOX_SIGNATURE_HEADER, type SandboxRecord, type SandboxStore } from '../../lib/payments/sandbox';
import { processWebhook, reconcilePayment, type PaymentStore, type StoredPayment } from '../../lib/payments/process';
import { hmacSha256Hex, safeEqualHex } from '../../lib/payments/signature';
import type { PaymentProvider, ProviderStatus, VerifiedEvent } from '../../lib/payments/types';

const SECRET = 'test-secret-at-least-16-chars';

function memorySandboxStore(): SandboxStore & { rows: Map<string, SandboxRecord> } {
  const rows = new Map<string, SandboxRecord>();
  return {
    rows,
    async create(r) { rows.set(r.providerReference, { ...r }); },
    async get(ref) { return rows.get(ref) ?? null; },
    async setStatus(ref, status) { const r = rows.get(ref); if (r && r.status === 'pending') r.status = status; },
  };
}

function fakeStore(payment: StoredPayment | null) {
  const calls: string[] = [];
  const seen = new Set<string>();
  const store: PaymentStore = {
    async recordEvent(e) {
      calls.push(`record:${e.signatureValid}`);
      if (seen.has(e.eventId)) return 'duplicate';
      seen.add(e.eventId);
      return 'recorded';
    },
    async findPaymentByReference(_p, ref) { return payment && payment.providerReference === ref ? payment : null; },
    async settle(id, ref, amount, currency) { calls.push(`settle:${id}:${ref}:${amount}:${currency}`); return 'settled'; },
    async fail(id, reason) { calls.push(`fail:${id}:${reason}`); return 'failed'; },
  };
  return { store, calls };
}

test('signature comparison is exact and rejects malformed input', () => {
  const sig = hmacSha256Hex(SECRET, '{"a":1}');
  assert.equal(safeEqualHex(sig, sig), true);
  assert.equal(safeEqualHex(sig, hmacSha256Hex(SECRET, '{"a":2}')), false);
  assert.equal(safeEqualHex(sig, sig.slice(0, -2)), false);
  assert.equal(safeEqualHex(null, sig), false);
  assert.equal(safeEqualHex('zz' + sig.slice(2), sig), false);
});

test('sandbox refuses a short secret', () => {
  assert.throws(() => new SandboxProvider('short', memorySandboxStore()));
});

test('sandbox collection creates a pending record and status query reflects it', async () => {
  const s = memorySandboxStore();
  const p = new SandboxProvider(SECRET, s);
  const res = await p.initiateCollection({ paymentId: 'pay-1', amountTzs: 5000, currency: 'TZS', msisdn: '255712345678', channel: 'mpesa', description: 'x' });
  assert.equal(res.status, 'pending');
  assert.match(res.providerReference, /^SBX-/);
  assert.deepEqual(await p.queryStatus(res.providerReference), { status: 'pending', amountTzs: 5000, currency: 'TZS' });
  await s.setStatus(res.providerReference, 'succeeded');
  assert.equal((await p.queryStatus(res.providerReference)).status, 'succeeded');
  assert.equal((await p.queryStatus('SBX-unknown')).status, 'failed');
});

test('sandbox webhook verification accepts its own signature and rejects tampering', async () => {
  const p = new SandboxProvider(SECRET, memorySandboxStore());
  const { rawBody, headers } = p.signCallback({ event_id: 'e1', reference: 'SBX-1', status: 'succeeded', amount: 5000, currency: 'TZS' });
  const ok = await p.verifyWebhook(headers, rawBody);
  assert.equal(ok?.providerReference, 'SBX-1');
  assert.equal(await p.verifyWebhook(headers, rawBody.replace('5000', '50')), null, 'body changed after signing');
  const forged = new Headers({ [SANDBOX_SIGNATURE_HEADER]: hmacSha256Hex('another-secret-value', rawBody) });
  assert.equal(await p.verifyWebhook(forged, rawBody), null, 'signed with the wrong secret');
  assert.equal(await p.verifyWebhook(new Headers(), rawBody), null, 'no signature');
});

/** A provider whose callbacks are always "valid", to prove the status API is what decides. */
function trustingProvider(status: ProviderStatus, claimed: VerifiedEvent['claimedStatus'] = 'succeeded'): PaymentProvider {
  return {
    name: 'test',
    isTest: true,
    async initiateCollection() { throw new Error('unused'); },
    async verifyWebhook(_h, raw) { return raw === 'bad' ? null : { eventId: raw, providerReference: 'REF-1', claimedStatus: claimed, payload: {} }; },
    async queryStatus() { return status; },
  };
}

const PAYMENT: StoredPayment = { id: 'pay-1', status: 'pending', providerReference: 'REF-1' };

test('webhook with a bad signature is rejected, logged, and settles nothing', async () => {
  const { store, calls } = fakeStore(PAYMENT);
  const r = await processWebhook(trustingProvider({ status: 'succeeded', amountTzs: 5000, currency: 'TZS' }), new Headers(), 'bad', store);
  assert.equal(r.httpStatus, 401);
  assert.deepEqual(calls, ['record:false']);
});

test('a callback claiming success does not settle while the provider says pending', async () => {
  const { store, calls } = fakeStore(PAYMENT);
  const r = await processWebhook(trustingProvider({ status: 'pending', amountTzs: 5000, currency: 'TZS' }, 'succeeded'), new Headers(), 'evt-1', store);
  assert.equal(r.outcome, 'pending');
  assert.ok(!calls.some((c) => c.startsWith('settle')));
});

test('settlement uses the amount reported by the provider status API, not the callback', async () => {
  const { store, calls } = fakeStore(PAYMENT);
  await processWebhook(trustingProvider({ status: 'succeeded', amountTzs: 300, currency: 'TZS' }), new Headers(), 'evt-2', store);
  assert.ok(calls.includes('settle:pay-1:REF-1:300:TZS'), 'the database then flags 300 vs the expected amount');
});

test('provider failure fails the payment', async () => {
  const { store, calls } = fakeStore(PAYMENT);
  const r = await processWebhook(trustingProvider({ status: 'failed', amountTzs: 0, currency: 'TZS', failureReason: 'insufficient_funds' }, 'failed'), new Headers(), 'evt-3', store);
  assert.equal(r.outcome, 'failed');
  assert.ok(calls.includes('fail:pay-1:insufficient_funds'));
});

test('unknown reference is acknowledged without action', async () => {
  const { store, calls } = fakeStore(null);
  const r = await processWebhook(trustingProvider({ status: 'succeeded', amountTzs: 5000, currency: 'TZS' }), new Headers(), 'evt-4', store);
  assert.equal(r.httpStatus, 202);
  assert.ok(!calls.some((c) => c.startsWith('settle')));
});

test('a duplicate callback still reconciles (settlement itself is idempotent in SQL)', async () => {
  const { store, calls } = fakeStore(PAYMENT);
  const p = trustingProvider({ status: 'succeeded', amountTzs: 5000, currency: 'TZS' });
  await processWebhook(p, new Headers(), 'evt-5', store);
  await processWebhook(p, new Headers(), 'evt-5', store);
  assert.equal(calls.filter((c) => c.startsWith('settle')).length, 2);
});

test('reconcile skips payments that are already final', async () => {
  const { store, calls } = fakeStore(null);
  const out = await reconcilePayment(trustingProvider({ status: 'succeeded', amountTzs: 1, currency: 'TZS' }), { id: 'x', status: 'succeeded', providerReference: 'R' }, store);
  assert.equal(out, 'already_final');
  assert.equal(calls.length, 0);
});

test('end to end with the sandbox: approve, sign, verify, query, settle', async () => {
  const s = memorySandboxStore();
  const p = new SandboxProvider(SECRET, s);
  const { providerReference } = await p.initiateCollection({ paymentId: 'pay-9', amountTzs: 76000, currency: 'TZS', msisdn: '255712345678', channel: 'mpesa', description: 'x' });
  const { store, calls } = fakeStore({ id: 'pay-9', status: 'pending', providerReference });
  await s.setStatus(providerReference, 'succeeded');
  const { rawBody, headers } = p.signCallback({ event_id: 'e9', reference: providerReference, status: 'succeeded', amount: 76000, currency: 'TZS' });
  const r = await processWebhook(p, headers, rawBody, store);
  assert.equal(r.outcome, 'settled');
  assert.ok(calls.includes(`settle:pay-9:${providerReference}:76000:TZS`));
});
