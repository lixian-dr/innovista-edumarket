import Link from 'next/link';
import type { ProductCardData } from '@/lib/catalog';
import { publicUrl, BUCKETS } from '@/lib/storage';
import type { Translate } from '@/lib/i18n/core';
import { Badge, Icon, Price } from './ui';

export function DivisionBadge({ division, t }: { division: ProductCardData['division']; t: Translate }) {
  const tone = division === 'digital' ? 'brand' : division === 'physical_teaching' ? 'dark' : 'outline';
  return <Badge tone={tone}>{t(`division.${division}.short`).toUpperCase()}</Badge>;
}

export function ProductCard({ p, t }: { p: ProductCardData; t: Translate }) {
  return (
    <Link href={`/p/${p.slug}`} className="flex flex-col overflow-hidden rounded-xl border border-line bg-white text-ink no-underline transition-shadow hover:shadow-md">
      <span className="flex h-28 items-center justify-center bg-brand-tint text-brand md:h-40">
        {p.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={publicUrl(BUCKETS.images, p.image)} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <Icon name={p.division === 'digital' ? 'file' : p.division === 'stationery' ? 'pen' : 'flask'} className="h-10 w-10" />
        )}
      </span>
      <span className="flex flex-1 flex-col gap-1.5 p-3">
        <span>
          <DivisionBadge division={p.division} t={t} />
        </span>
        <span className="line-clamp-2 min-h-10 text-sm font-bold leading-5">{p.title}</span>
        <span className="text-xs text-slate">{p.sellerName}</span>
        {p.rating_count > 0 ? (
          <span className="flex items-center gap-1 text-xs text-slate">
            <Icon name="star" className="h-3.5 w-3.5 fill-rating text-rating" />
            <span className="font-bold text-ink">{p.rating_avg.toFixed(1)}</span> ({p.rating_count})
          </span>
        ) : null}
        <Price amount={p.price_tzs} className="mt-auto text-base" />
      </span>
    </Link>
  );
}

export function ProductGrid({ items, t }: { items: ProductCardData[]; t: Translate }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {items.map((p) => (
        <ProductCard key={p.id} p={p} t={t} />
      ))}
    </div>
  );
}
