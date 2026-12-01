import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getViewer } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { localName } from '@/lib/i18n/core';
import { publicUrl, BUCKETS } from '@/lib/storage';
import { formatDate, formatTZS } from '@/lib/format';
import { addToCart, toggleWishlist } from '@/app/cart/actions';
import { ActionForm, SubmitButton } from '@/components/forms';
import { DivisionBadge } from '@/components/ProductCard';
import { Badge, ButtonLink, Card, Icon, Notice, Price, SectionTitle, buttonClass, inputClass } from '@/components/ui';

type Params = Promise<{ slug: string }>;

async function load(slug: string) {
  const { supabase } = await getViewer();
  const { data } = await supabase
    .from('products')
    .select('*, categories(name_en, name_sw, slug), education_levels(name_en, name_sw), subjects(name_en, name_sw)')
    .eq('slug', slug)
    .maybeSingle();
  return data;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const p = await load((await params).slug);
  return p ? { title: p.title, description: String(p.description ?? '').slice(0, 160) } : {};
}

export default async function ProductPage({ params }: { params: Params }) {
  const { slug } = await params;
  const { t, locale } = await getT();
  const { supabase, user } = await getViewer();
  const p = await load(slug);
  if (!p) notFound();

  const [images, previews, variants, reviews, seller, ent, wish] = await Promise.all([
    supabase.from('product_images').select('storage_path, alt_text').eq('product_id', p.id).order('sort_order'),
    supabase.from('product_previews').select('storage_path, file_name').eq('product_id', p.id).order('created_at'),
    supabase.from('product_variants').select('id, option_label, price_tzs, stock_qty, reserved_qty, low_stock_threshold').eq('product_id', p.id).order('created_at'),
    supabase.from('reviews').select('id, reviewer_name, rating, body, seller_reply, created_at').eq('product_id', p.id).eq('status', 'visible').order('created_at', { ascending: false }).limit(20),
    supabase.from('seller_storefronts').select('display_name, slug').eq('id', p.seller_id).maybeSingle(),
    user ? supabase.from('entitlements').select('id').eq('product_id', p.id).eq('user_id', user.id).is('revoked_at', null).maybeSingle() : Promise.resolve({ data: null }),
    user ? supabase.from('wishlist_items').select('product_id').eq('product_id', p.id).eq('user_id', user.id).maybeSingle() : Promise.resolve({ data: null }),
  ]);

  const digital = p.division === 'digital';
  const vars = (variants.data ?? []).map((v) => ({ ...v, available: Math.max(0, v.stock_qty - v.reserved_qty) }));
  const anyStock = vars.some((v) => v.available > 0);
  const firstImage = images.data?.[0];

  return (
    <div className="pb-24 md:pb-0">
      {p.status !== 'published' ? <div className="mb-4"><Notice tone="warning">{t('product.notPublished')}</Notice></div> : null}

      <div className="md:grid md:grid-cols-2 md:gap-8">
        <div className="flex flex-col gap-3">
          <div className="flex h-64 items-center justify-center overflow-hidden rounded-xl bg-brand-tint text-brand md:h-96">
            {firstImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={publicUrl(BUCKETS.images, firstImage.storage_path)} alt={firstImage.alt_text || p.title} className="h-full w-full object-cover" />
            ) : (
              <span className="flex flex-col items-center gap-2 text-sm"><Icon name={digital ? 'file' : 'flask'} className="h-10 w-10" />{t('product.noImage')}</span>
            )}
          </div>
          {(images.data?.length ?? 0) > 1 ? (
            <div className="flex gap-2 overflow-x-auto">
              {images.data!.slice(1).map((img) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={img.storage_path} src={publicUrl(BUCKETS.images, img.storage_path)} alt={img.alt_text || ''} className="h-20 w-20 shrink-0 rounded-lg object-cover" />
              ))}
            </div>
          ) : null}
          {digital ? (
            <div className="flex flex-wrap gap-2">
              {(previews.data ?? []).length ? (
                previews.data!.map((pv, i) => (
                  <a key={pv.storage_path} href={publicUrl(BUCKETS.previews, pv.storage_path)} target="_blank" rel="noopener" className={buttonClass('secondary', { small: true })}>
                    {t('product.openPreview', { n: i + 1 })}
                  </a>
                ))
              ) : (
                <p className="text-sm text-slate">{t('product.noPreview')}</p>
              )}
            </div>
          ) : null}
        </div>

        <div className="mt-4 flex flex-col gap-3 md:mt-0">
          <div><DivisionBadge division={p.division} t={t} /></div>
          <h1 className="font-heading text-2xl font-bold leading-tight">{p.title}</h1>
          {p.rating_count > 0 ? (
            <p className="flex items-center gap-1.5 text-sm text-slate">
              <Icon name="star" className="h-4 w-4 fill-rating text-rating" />
              <strong className="text-ink">{Number(p.rating_avg).toFixed(1)}</strong> · {t('product.reviewsCount', { n: p.rating_count })}
            </p>
          ) : null}
          <Price amount={p.price_tzs} className="text-3xl" />
          <p className="flex items-center gap-2 text-sm font-bold text-success">
            <Icon name={digital ? 'download' : 'truck'} className="h-5 w-5" />
            {digital ? t('product.instant') : t('product.ships')}
          </p>

          {seller.data ? (
            <Link href={`/s/${seller.data.slug}`} className="flex min-h-14 items-center gap-3 rounded-xl border border-line bg-white p-3 text-ink no-underline">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-brand font-heading font-bold text-white">
                {seller.data.display_name.slice(0, 2).toUpperCase()}
              </span>
              <span className="flex flex-1 flex-col">
                <span className="font-bold">{seller.data.display_name}</span>
                <span className="text-sm font-bold text-success">{t('product.verifiedSeller')}</span>
              </span>
              <span className="text-sm font-bold text-brand">{t('product.visitShop')}</span>
            </Link>
          ) : null}

          {ent.data ? (
            <Card className="flex flex-col gap-3">
              <p className="font-bold">{t('product.owned')}</p>
              <a href={`/api/downloads/${p.id}`} className={buttonClass('primary', { full: true })}>
                <Icon name="download" /> {t('common.download')}
              </a>
            </Card>
          ) : p.status === 'published' ? (
            <Card className="scroll-mt-24">
              <span id="buy" />
              <ActionForm action={addToCart} className="flex flex-col gap-3">
                <input type="hidden" name="productId" value={p.id} />
                <input type="hidden" name="slug" value={p.slug} />
                {!digital ? (
                  <>
                    <label className="flex flex-col gap-1.5 text-sm font-bold">
                      {t('product.option')}
                      <select name="variantId" className={inputClass} defaultValue={vars.find((v) => v.available > 0)?.id}>
                        {vars.map((v) => (
                          <option key={v.id} value={v.id} disabled={v.available === 0}>
                            {v.option_label} · TZS {Number(v.price_tzs ?? p.price_tzs).toLocaleString('en-US')} ·{' '}
                            {v.available === 0 ? t('product.outOfStock') : v.available <= v.low_stock_threshold ? t('product.lowStock', { n: v.available }) : t('product.inStock')}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1.5 text-sm font-bold">
                      {t('product.quantity')}
                      <input name="quantity" type="number" min={1} max={999} defaultValue={1} className={inputClass} />
                    </label>
                  </>
                ) : null}
                {digital || anyStock ? (
                  <SubmitButton pendingLabel={t('common.working')} full>
                    {t('product.addToCart')}
                  </SubmitButton>
                ) : (
                  <Badge tone="danger">{t('product.outOfStock')}</Badge>
                )}
                <Link href="/cart" className="text-center text-sm font-bold">{t('cart.viewCart')}</Link>
              </ActionForm>
              <form action={toggleWishlist} className="mt-2">
                <input type="hidden" name="productId" value={p.id} />
                <input type="hidden" name="slug" value={p.slug} />
                <button type="submit" className={buttonClass('text', { full: true, small: true })}>
                  <Icon name="heart" className={`h-5 w-5 ${wish.data ? 'fill-brand' : ''}`} />
                  {wish.data ? t('product.removeFromWishlist') : t('product.addToWishlist')}
                </button>
              </form>
            </Card>
          ) : null}

          <Card>
            <SectionTitle>{t('product.details')}</SectionTitle>
            <dl className="grid grid-cols-[120px_1fr] gap-y-2 text-sm">
              <dt className="text-slate">{t('product.category')}</dt>
              <dd>{localName(p.categories, locale)}</dd>
              {p.education_levels ? (<><dt className="text-slate">{t('product.level')}</dt><dd>{localName(p.education_levels, locale)}</dd></>) : null}
              {p.subjects ? (<><dt className="text-slate">{t('product.subject')}</dt><dd>{localName(p.subjects, locale)}</dd></>) : null}
              <dt className="text-slate">{t('product.language')}</dt>
              <dd>{t(`lang.${p.language as 'en' | 'sw' | 'both'}`)}</dd>
              {p.resource_type ? (<><dt className="text-slate">{t('product.type')}</dt><dd>{p.resource_type}</dd></>) : null}
            </dl>
          </Card>
        </div>
      </div>

      {p.description ? (
        <Card className="mt-4">
          <SectionTitle>{t('product.description')}</SectionTitle>
          <p className="whitespace-pre-line leading-7">{p.description}</p>
        </Card>
      ) : null}

      <Card className="mt-4">
        <SectionTitle>{t('product.reviews')}</SectionTitle>
        {(reviews.data ?? []).length === 0 ? (
          <p className="text-slate">{t('product.noReviews')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {reviews.data!.map((r) => (
              <li key={r.id} className="py-3">
                <div className="flex justify-between text-sm">
                  <strong>{r.reviewer_name}</strong>
                  <span className="text-slate">{t('product.ratingOutOf', { n: r.rating })}</span>
                </div>
                <p className="text-xs font-bold text-success">{t('product.verifiedPurchase')} · {formatDate(r.created_at, locale)}</p>
                {r.body ? <p className="mt-1">{r.body}</p> : null}
                {r.seller_reply ? (
                  <p className="mt-2 rounded-lg bg-surface p-3 text-sm"><strong>{t('product.sellerReply')}:</strong> {r.seller_reply}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <p className="mt-4">
        <Link href={`/copyright/report?product=${p.slug}`} className="text-sm text-slate">{t('product.report')}</Link>
      </p>

      {!ent.data && p.status === 'published' ? (
        <div className="fixed inset-x-0 bottom-16 z-20 border-t border-line bg-white p-3 md:hidden">
          <ButtonLink href="#buy" full>
            {t('product.addToCart')} · {formatTZS(p.price_tzs)}
          </ButtonLink>
        </div>
      ) : null}
    </div>
  );
}
