import { requireSeller } from '@/lib/seller';
import { getT } from '@/lib/i18n/server';
import { SideNav } from '@/components/SideNav';

export const metadata = { title: 'Seller dashboard', robots: { index: false } };

export default async function SellerLayout({ children }: { children: React.ReactNode }) {
  const { seller } = await requireSeller();
  const { t } = await getT();
  const items = [
    { href: '/seller', label: t('seller.overview') },
    { href: '/seller/products', label: t('seller.products') },
    { href: '/seller/orders', label: t('seller.orders') },
    { href: '/seller/earnings', label: t('seller.earnings') },
    { href: '/seller/delivery', label: t('seller.delivery') },
    { href: '/seller/reviews', label: t('seller.reviews') },
  ];
  return (
    <div className="md:grid md:grid-cols-[220px_1fr] md:gap-6">
      <div>
        <p className="mb-2 hidden px-1 text-sm text-slate md:block">{seller.display_name}</p>
        <SideNav items={items} label={t('seller.menu')} root="/seller" />
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
