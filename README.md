# Innovista EduMarket

Multi-vendor marketplace for Tanzanian teaching resources, teaching materials and stationery.
Owned by Innovista Prime. Built with Next.js 15 (App Router, TypeScript), Tailwind CSS 4,
Supabase (Postgres, Auth, Storage) and Vercel.

> **Status: release candidate for staging, not yet production.** Every feature in the blueprint
> is implemented against a real database with row-level security. Payments run on a clearly
> labelled **sandbox** until Innovista Prime chooses a mobile money aggregator. See
> [Before going live](#before-going-live).

## What is in the box

| Area | What works |
| --- | --- |
| Accounts | Sign-up with email confirmation, sign-in, password reset, profile, language (Kiswahili default, English) |
| Catalog | Three divisions, categories, levels, subjects; prefix search; filters; sort; pagination; seller storefronts |
| Product page | Images, free previews, options with live stock, verified-purchase reviews, wishlist, copyright report link |
| Cart and checkout | Cart grouped by seller, stock and ownership warnings, saved addresses, delivery fee per seller and region, M-Pesa / Mixx by Yas / Airtel Money / HaloPesa selection |
| Payments | One SQL transaction creates the order, reserves stock and snapshots commission; provider push; signed webhook + status query; idempotent settlement; expiry and reconciliation jobs; amount, reference and late-payment checks flag orders for admin review |
| Digital delivery | Private bucket, entitlement check, 60-second signed links, download log, 20 per hour limit |
| Physical delivery | Shipment per seller, packed → dispatched → delivered, tracking reference, buyer confirms delivery |
| Buyer account | Orders, order detail, library, wishlist, addresses, reviews, refund requests, pay-again |
| Seller | Application (individual or business) with document upload, dashboard, products (draft → review → live), file versions, previews, photos, options and stock, orders to fulfil, delivery fees, ledger, payout accounts, payout requests, review replies |
| Admin | Overview, seller approval and suspension, product moderation with file download, payment monitor, refunds, payouts, commission rules and settings, copyright complaints, review moderation, categories and subjects, admin roles, audit log |

## Tests

```bash
npm test             # 23 unit tests: payments flow, signatures, phone numbers, search, uploads, i18n
npm run check:i18n   # every translation key used in code exists in both languages
npm run test:db      # 95 database tests on a throwaway Postgres 15+ (needs psql and createdb)
npm run typecheck
```

The database tests run the real migrations and check, among others: users cannot read each
other's data or grant themselves roles; pending sellers cannot list; sellers cannot publish
themselves or keep a product live while editing; buyers cannot set prices, mark orders paid or
call settlement; the last unit cannot be sold twice; wrong amounts, unknown references and late
money never settle; refunds net the ledger to zero and revoke downloads; sellers cannot withdraw
uncleared or excess money; storage folders are isolated; copyright review hides products.

`test:db` needs a local Postgres. Example: `PGHOST=localhost PGUSER=postgres npm run test:db`.

## Run it locally

Requirements: Node 20.9+, a Supabase project (or the Supabase CLI with Docker for a local stack).

```bash
npm install
cp .env.example .env.local      # fill in the Supabase URL and keys
npx supabase init               # once; keeps the existing migrations
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push            # applies supabase/migrations
# then run supabase/seed.sql once in the Supabase SQL editor (categories, levels, subjects, settings)
npm run dev
```

Then, in this order:

1. **Sign up** at `/auth/sign-up` and confirm the email.
2. **Make yourself admin** in the SQL editor:
   `insert into public.user_roles (user_id, role) select id, 'admin' from auth.users where email = 'you@example.com';`
3. **Set the commission** at `/admin/commissions`. Checkout stays closed until a rate exists.
4. **Apply as a seller** with a second account at `/sell/apply`, approve it at `/admin/sellers`.
5. **Add a product**, upload its file or add stock, submit it, publish it at `/admin/products`.
6. **Buy it** with a third account. On the payment screen use **Open the test payment simulator**
   and press **Approve**. The order turns paid and the file appears in the library.

## Project layout

```
app/                    pages, server actions and API routes (one folder per route)
  api/webhooks/payments/[provider]   payment callbacks
  api/payments/[id]/status           buyer polling, with provider re-check
  api/downloads/[productId]          signed download links
  api/cron/*                         order expiry, payment reconciliation (Vercel Cron)
  dev/sandbox-pay/[id]               test payment simulator (sandbox only, never in production)
components/             UI kit in the approved brand (Deep Blue, Charcoal, Light Grey; Montserrat, Lato)
lib/                    Supabase clients, auth guards, catalog, cart, payments, i18n, helpers
messages/en.ts, sw.ts   all buyer and seller UI text (486 keys)
supabase/migrations/    schema, RLS, SQL functions, storage
supabase/tests/         database test suite and a small Supabase shim for plain Postgres
tests/unit/             node:test unit tests
docs/                   deployment, payments, decisions
```

## Before going live

These are business or legal decisions, or need accounts only Innovista Prime can open:

- [ ] **Payment provider.** Sign up with a licensed Tanzanian aggregator, get sandbox keys and its
  API documentation, and add an adapter (see `docs/payments.md`). The sandbox is refused when
  `VERCEL_ENV=production`, so the live site cannot take test payments.
- [ ] **Holding customer money.** Confirm with the provider and a Tanzanian adviser that
  Innovista Prime may collect payments and pay sellers later.
- [ ] **Commission rate**, payout minimum and holding periods (placeholders: 7 days digital,
  3 days after delivery, TZS 10,000 minimum).
- [ ] **Refund window and returns policy.**
- [ ] **Legal pages.** `/legal/*` are outlines marked as drafts; a Tanzanian lawyer must write the final text.
- [ ] **Kiswahili review.** All strings exist in Kiswahili; a native speaker should proofread `messages/sw.ts`.
- [ ] **Email.** Configure custom SMTP in Supabase Auth so confirmation emails come from your domain.

Not yet built (documented gaps, none needed for a staging launch): email receipts and
notifications, phone OTP sign-in, rate limiting and CAPTCHA on public forms (needs a store such
as Upstash), automatic preview generation from PDFs, watermarking of downloaded PDFs, admin
pages in Kiswahili, and a provider refund/payout API (refunds and payouts are recorded manually
with their transfer reference).
