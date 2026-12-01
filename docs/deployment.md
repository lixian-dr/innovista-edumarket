# Deployment

Two Supabase projects (staging, production) and one Vercel project with two environments.

## Supabase (each project)

1. Create the project in a region close to Tanzania (for example `eu-central-1` or the closest available).
2. `npx supabase link --project-ref <ref>` then `npx supabase db push` to apply `supabase/migrations`.
3. Run `supabase/seed.sql` once in the SQL editor.
4. **Authentication → Providers → Email**: keep **Confirm email** on. Minimum password length 8.
5. **Authentication → URL configuration**: Site URL = your site; add
   `https://<site>/auth/callback` to Redirect URLs (and `http://localhost:3000/auth/callback` on staging).
6. **Authentication → SMTP**: configure your own sender before launch.
7. **Project settings → API**: copy the URL, anon key and service-role key into Vercel.
8. Production: enable Point-in-Time Recovery (paid plan) and check daily backups.
9. Make the first admin with the SQL in the README.

Storage buckets and their policies are created by the migration; nothing to click.

## Vercel

1. Import the repository. Framework preset: Next.js.
2. Environment variables (Production and Preview separately), names as in `.env.example`:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
   `NEXT_PUBLIC_SITE_URL`, `PAYMENTS_PROVIDER`, provider secrets, `CRON_SECRET`.
3. `vercel.json` schedules the two cron jobs every 5 minutes. The Hobby plan only allows daily
   cron jobs, so use a Pro plan, or call the two endpoints from an external scheduler with
   `Authorization: Bearer $CRON_SECRET`.
4. Add the domain and point `NEXT_PUBLIC_SITE_URL` at it.

## Release routine

1. Every change: `npm test`, `npm run check:i18n`, `npm run typecheck`, `npm run test:db`, `npm run build`.
2. Apply new migrations to staging (`supabase db push` against staging), test, then production.
3. Migrations only move forward. Keep each release compatible with the previous app version
   for one deploy so a Vercel rollback never needs a database restore.

## Monitoring

- `/api/health` for an uptime monitor.
- `/admin` shows payments under review and the closed-checkout warning.
- Vercel logs: search for `webhook processing failed`, `payment initiation failed`, `status reconcile failed`.
- Add an error tracker (for example Sentry) before launch.
