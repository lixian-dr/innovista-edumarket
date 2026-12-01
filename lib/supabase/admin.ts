import 'server-only';
import { createClient } from '@supabase/supabase-js';

/**
 * Service-role client. Bypasses row-level security, so it is used ONLY in:
 * the payment webhook, payment reconciliation, cron jobs, signed download links,
 * and admin views of private seller documents.
 */
export function createAdminClient() {
  // Trim: a key pasted into a dashboard often carries a stray space or newline.
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY is not set');
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
