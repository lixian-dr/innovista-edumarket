import { requireUser } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { productCardsByIds } from '@/lib/catalog';
import { ProductGrid } from '@/components/ProductCard';
import { Empty, PageTitle } from '@/components/ui';

export const metadata = { title: 'Wishlist' };

export default async function WishlistPage() {
  const { t } = await getT();
  const { supabase, user } = await requireUser('/account/wishlist');
  const { data } = await supabase.from('wishlist_items').select('product_id').eq('user_id', user.id).order('created_at', { ascending: false });
  const items = await productCardsByIds((data ?? []).map((w) => w.product_id));
  return (
    <div>
      <PageTitle>{t('account.wishlist')}</PageTitle>
      {items.length ? <ProductGrid items={items} t={t} /> : <Empty title={t('account.noWishlist')} />}
    </div>
  );
}
