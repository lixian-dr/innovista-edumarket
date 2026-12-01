import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isCronAuthorised } from '@/lib/cron';

export const dynamic = 'force-dynamic';

/** Closes unpaid orders past their expiry and releases reserved stock. */
export async function GET(request: Request) {
  if (!isCronAuthorised(request)) return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  const { data, error } = await createAdminClient().rpc('expire_orders');
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ expired: data });
}
