import { notFound } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/server';
import { searchProducts } from '@/lib/catalog';
import { ProductGrid } from '@/components/ProductCard';
import { Badge, Empty, PageTitle } from '@/components/ui';

export default async function StorefrontPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { t } = await getT();
  const supabase = await createClient();
  const { data: seller } = await supabase.from('seller_storefronts').select('*').eq('slug', slug).maybeSingle();
  if (!seller) notFound();
  const { items } = await searchProducts({ sellerId: seller.id, sort: 'newest' });

  return (
    <div>
      <div className="mb-6 flex items-center gap-4">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand font-heading text-xl font-bold text-white">
          {seller.display_name.slice(0, 2).toUpperCase()}
        </span>
        <div>
          <PageTitle sub={seller.region}>{seller.display_name}</PageTitle>
          <Badge tone="success">{t('product.verifiedSeller')}</Badge>
        </div>
      </div>
      {seller.bio ? <p className="mb-6 max-w-2xl whitespace-pre-line">{seller.bio}</p> : null}
      {items.length ? <ProductGrid items={items} t={t} /> : <Empty title={t('home.empty')} />}
    </div>
  );
}
