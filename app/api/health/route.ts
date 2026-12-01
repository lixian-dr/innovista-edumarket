import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const supabase = await createClient();
  const { error } = await supabase.from('categories').select('id', { head: true, count: 'exact' });
  return NextResponse.json({ ok: !error, time: new Date().toISOString() }, { status: error ? 503 : 200 });
}
