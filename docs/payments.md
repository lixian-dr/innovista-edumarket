# Payments

## The rule

An order is marked paid only by `settle_payment()` in Postgres, which only the service role can
call, and only after all of these:

1. The provider callback's signature is valid (`verifyWebhook`).
2. The event is logged in `payment_events` (unique per provider event id).
3. The provider's **status API** confirms success (`queryStatus`). The callback's own claim is never trusted.
4. Amount, currency and provider reference match the payment row.
5. The order is still `awaiting_payment` (not expired).

Any mismatch sets the payment to `under_review` and leaves the order unpaid. It shows on
`/admin/payments` and the admin overview. The browser never reports success; the waiting
screen only polls the server.

## Flow

```
checkout action
  └─ create_order()            one transaction: lines, prices from DB, stock reserved,
                               commission snapshot, shipments, payment row, cart emptied
  └─ provider.initiateCollection()  push prompt to the buyer's phone
buyer approves with PIN
provider → POST /api/webhooks/payments/<provider>
  └─ processWebhook() → reconcilePayment() → settle_payment() | fail_payment()
cron every 5 min
  └─ /api/cron/expire-orders        closes unpaid orders after 15 min, releases stock
  └─ /api/cron/reconcile-payments   re-asks the provider about pending payments (lost callbacks)
```

Settlement grants downloads, commits stock, writes the seller ledger (sale, commission,
delivery fee) and audits the event.

## Sandbox

`PAYMENTS_PROVIDER=sandbox` uses `lib/payments/sandbox.ts`. It moves no money. A record in
`sandbox_payments` plays the provider's database. The page `/dev/sandbox-pay/<paymentId>`
plays the buyer's phone: Approve or Decline sends an HMAC-signed callback through the same
`processWebhook()` as the HTTP endpoint, followed by a status query.

The site shows a yellow "Test mode" bar while the sandbox is active, and
`getPaymentProvider()` throws if the sandbox is configured where `VERCEL_ENV=production`.

To exercise the HTTP endpoint itself:

```bash
BODY='{"event_id":"evt-1","reference":"SBX-...","status":"succeeded","amount":5000,"currency":"TZS"}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$SANDBOX_WEBHOOK_SECRET" | cut -d' ' -f2)
curl -X POST http://localhost:3000/api/webhooks/payments/sandbox \
  -H "content-type: application/json" -H "x-sandbox-signature: $SIG" -d "$BODY"
```

## Adding the real provider

Do this from the provider's official documentation, with their sandbox credentials. Nothing
about any provider's API is assumed in this codebase.

1. Create `lib/payments/<provider>.ts` implementing `PaymentProvider` (`lib/payments/types.ts`):
   - `initiateCollection`: the provider's push / USSD collection request. Send our
     `paymentId` as your reference and the payment's idempotency key if supported.
   - `verifyWebhook`: their exact signature or token scheme over the raw body. Return `null` on any doubt.
   - `queryStatus`: their transaction status endpoint. Must return the amount and currency they hold.
2. Register it in `getPaymentProvider()` in `lib/payments/server.ts` and add its secrets to `.env.example`.
3. Set the provider's callback URL to `https://<site>/api/webhooks/payments/<provider-name>`.
4. Add unit tests like `tests/unit/payments.test.ts` with recorded sandbox payloads.
5. On staging, run real sandbox payments: approve, decline, timeout, duplicate callback,
   and a callback with a changed amount (must end `under_review`).
6. Payouts and refunds: until the provider's disbursement API is integrated, admins send money
   manually and record the transfer reference in `/admin/payouts` and `/admin/refunds`.
