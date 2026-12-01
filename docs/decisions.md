# Decisions and changes from the blueprint

Each change from the Phase 0 architecture document, and why.

| Blueprint | Built | Why |
| --- | --- | --- |
| `next-intl` with `/sw` and `/en` URL prefixes | Own dictionary (`messages/*.ts`), language in a cookie and on the profile | Fewer moving parts; TypeScript forces every key to exist in both languages. URL prefixes for search engines can be added later without changing pages. |
| Phone OTP | Email and password only | Needs an SMS provider and budget (open decision). |
| `notifications`, `product_views`, `product_moderation`, `webhook_failures` tables | Not created | Moderation history is in `audit_logs` and the product's `rejection_reason`; failed callbacks are in `payment_events` with `signature_valid = false`; notifications and view analytics come with email. |
| Provider chosen at checkout from settings | The server action assigns the provider from `PAYMENTS_PROVIDER` | One source of truth for which provider is live. |
| Commission default | No default: checkout refuses to run until an admin sets a rate | The rate is a business decision; a guessed number would be charged silently. |
| Editing a live product | Sends it back to review (enforced by RLS) | Stops a seller swapping a reviewed file or description after approval. |
| Physical returns restock automatically | Not automatic | Returns depend on the returns policy (open decision); stock is adjusted by the seller. |
| Refund and payout via provider API | Recorded manually with the transfer reference | No provider chosen; no API invented. |
| Admin pages bilingual | English only | Internal staff tool; buyer and seller screens are fully bilingual. |

## Money rules

- Amounts are whole shillings in `bigint`.
- Commission is `floor(line_total × rate_bps / 10000)`, fixed on the order line at checkout.
- Seller balance = sum of `ledger_entries` where `available_at <= now()`. No stored balance.
- A payout request debits the ledger at once; rejection or failure credits it back.
- An approved refund clears the item's earnings, debits the line total and returns the
  commission, so the item nets to zero for the seller.
