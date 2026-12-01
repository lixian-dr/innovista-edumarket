import 'server-only';
import { cache } from 'react';
import { redirect } from 'next/navigation';
import { requireUser } from './auth';

/** The signed-in user's approved seller profile, or a redirect to the application page. */
export const requireSeller = cache(async () => {
  const viewer = await requireUser('/seller');
  const { data: seller } = await viewer.supabase
    .from('seller_profiles')
    .select('id, display_name, slug, status, seller_type, divisions')
    .eq('user_id', viewer.user.id)
    .maybeSingle();
  if (!seller || seller.status !== 'approved') redirect('/sell/apply');
  return { ...viewer, seller: seller as { id: string; display_name: string; slug: string; status: string; seller_type: string; divisions: string[] } };
});
