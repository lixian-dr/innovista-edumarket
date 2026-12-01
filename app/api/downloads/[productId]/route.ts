import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { isUuid } from '@/lib/forms';
import { BUCKETS } from '@/lib/storage';

const LINK_SECONDS = 60;
const MAX_DOWNLOADS_PER_HOUR = 20;

/**
 * Issues a 60-second signed link to a paid file. Allowed for: a buyer with an active
 * entitlement, the product's own seller, or an admin reviewing the product.
 */
export async function GET(request: Request, { params }: { params: Promise<{ productId: string }> }) {
  const { productId } = await params;
  if (!isUuid(productId)) return new NextResponse('Not found', { status: 404 });

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.redirect(new URL(`/auth/sign-in?next=${encodeURIComponent('/account/library')}`, request.url));
  }

  const [{ data: ent }, { data: owns }, { data: admin }] = await Promise.all([
    supabase.from('entitlements').select('id, revoked_at').eq('user_id', user.id).eq('product_id', productId).maybeSingle(),
    supabase.rpc('owns_product', { p_product: productId }),
    supabase.rpc('is_admin'),
  ]);
  const buyer = !!ent && !ent.revoked_at;
  if (!buyer && !owns && !admin) return new NextResponse('You do not have access to this file.', { status: 403 });

  const db = createAdminClient();
  const { data: asset } = await db
    .from('digital_assets')
    .select('id, storage_path, file_name')
    .eq('product_id', productId)
    .eq('is_current', true)
    .maybeSingle();
  if (!asset) return new NextResponse('File not found', { status: 404 });

  if (buyer) {
    const since = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await db.from('download_logs').select('id', { count: 'exact', head: true }).eq('entitlement_id', ent!.id).gte('created_at', since);
    if ((count ?? 0) >= MAX_DOWNLOADS_PER_HOUR) return new NextResponse('Too many downloads. Try again later.', { status: 429 });
    await db.from('download_logs').insert({ entitlement_id: ent!.id, asset_id: asset.id });
  }

  const { data: signed, error } = await db.storage.from(BUCKETS.assets).createSignedUrl(asset.storage_path, LINK_SECONDS, { download: asset.file_name });
  if (error || !signed) return new NextResponse('Could not create download link', { status: 500 });
  return NextResponse.redirect(signed.signedUrl, { status: 303, headers: { 'Cache-Control': 'no-store' } });
}
