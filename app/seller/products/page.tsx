import Link from 'next/link';
import { requireSeller } from '@/lib/seller';
import { getT } from '@/lib/i18n/server';
import { formatTZS } from '@/lib/format';
import { StatusBadge } from '@/components/StatusBadge';
import { ButtonLink, Empty, PageTitle } from '@/components/ui';

export default async function SellerProductsPage() {
  const { t } = await getT();
  const { supabase, seller } = await requireSeller();
  const { data: products } = await supabase
    .from('products')
    .select('id, title, status, price_tzs, division, sales_count, rejection_reason, product_variants(stock_qty, reserved_qty, low_stock_threshold)')
    .eq('seller_id', seller.id)
    .order('updated_at', { ascending: false });

  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <PageTitle>{t('sp.title')}</PageTitle>
        <ButtonLink href="/seller/products/new" small>{t('seller.addProduct')}</ButtonLink>
      </div>
      {(products ?? []).length === 0 ? (
        <Empty title={t('sp.empty')} action={<ButtonLink href="/seller/products/new">{t('sp.new')}</ButtonLink>} />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
          {products!.map((p) => {
            const stock = (p.product_variants ?? []).reduce((s, v) => s + (v.stock_qty - v.reserved_qty), 0);
            const low = p.division !== 'digital' && (p.product_variants ?? []).some((v) => v.stock_qty - v.reserved_qty <= v.low_stock_threshold);
            return (
              <li key={p.id}>
                <Link href={`/seller/products/${p.id}`} className="flex flex-col gap-1 px-4 py-3 text-ink no-underline">
                  <span className="flex justify-between gap-3"><strong>{p.title}</strong><span className="whitespace-nowrap">{formatTZS(p.price_tzs)}</span></span>
                  <span className="flex flex-wrap items-center gap-2 text-sm text-slate">
                    <StatusBadge status={p.status} label={t(`pstatus.${p.status as 'draft'}`)} />
                    {t(`division.${p.division as 'digital'}.short`)} · {t('sp.sold', { n: p.sales_count })}
                    {p.division !== 'digital' ? <span className={low ? 'font-bold text-warning' : ''}>· {t('sp.stock')}: {stock}</span> : null}
                  </span>
                  {p.status === 'rejected' && p.rejection_reason ? <span className="text-sm text-danger">{t('sp.rejectedReason', { reason: p.rejection_reason })}</span> : null}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
