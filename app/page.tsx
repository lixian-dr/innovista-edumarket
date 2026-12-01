import Link from 'next/link';
import { getT } from '@/lib/i18n/server';
import { DIVISIONS, searchProducts } from '@/lib/catalog';
import { ProductGrid } from '@/components/ProductCard';
import { ButtonLink, Empty, Icon, SectionTitle } from '@/components/ui';

export default async function HomePage() {
  const { t } = await getT();
  const [popular, newest] = await Promise.all([
    searchProducts({ sort: 'relevance', page: 1 }),
    searchProducts({ sort: 'newest', page: 1 }),
  ]);
  const icons = { digital: 'file', physical_teaching: 'flask', stationery: 'pen' } as const;

  return (
    <div className="flex flex-col gap-8">
      <section className="-mx-4 -mt-5 bg-brand px-4 py-8 text-white md:mx-0 md:mt-0 md:rounded-2xl md:px-10 md:py-14">
        <h1 className="max-w-2xl font-heading text-3xl font-bold leading-tight md:text-4xl">{t('home.heroTitle')}</h1>
        <p className="mt-3 max-w-xl text-brand-tint">{t('home.heroBody')}</p>
        <Link href="/search" className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-white px-6 font-bold text-brand no-underline md:w-auto">
          {t('home.heroCta')}
        </Link>
      </section>

      <section>
        <SectionTitle>{t('home.divisions')}</SectionTitle>
        <div className="grid gap-3 md:grid-cols-3">
          {DIVISIONS.map((d) => (
            <Link key={d} href={`/search?division=${d}`} className="flex min-h-18 items-center gap-3 rounded-xl border border-line bg-white p-3 text-ink no-underline hover:border-brand">
              <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-brand-tint text-brand">
                <Icon name={icons[d]} />
              </span>
              <span className="flex flex-1 flex-col">
                <span className="font-bold">{t(`division.${d}`)}</span>
                <span className="text-sm text-slate">{t(`division.${d}.desc`)}</span>
              </span>
              <Icon name="chevron" className="h-5 w-5 text-slate" />
            </Link>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle action={<Link href="/search" className="min-h-11 content-center text-sm font-bold">{t('common.seeAll')}</Link>}>
          {t('home.popular')}
        </SectionTitle>
        {popular.items.length ? <ProductGrid items={popular.items.slice(0, 8)} t={t} /> : <Empty title={t('home.empty')} />}
      </section>

      {newest.items.length > 0 ? (
        <section>
          <SectionTitle action={<Link href="/search?sort=newest" className="min-h-11 content-center text-sm font-bold">{t('common.seeAll')}</Link>}>
            {t('home.newest')}
          </SectionTitle>
          <ProductGrid items={newest.items.slice(0, 4)} t={t} />
        </section>
      ) : null}

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-line bg-white p-5">
          <h2 className="font-heading text-lg font-semibold">{t('home.trustTitle')}</h2>
          <ul className="mt-3 flex flex-col gap-3">
            {(['home.trust1', 'home.trust2', 'home.trust3'] as const).map((k, i) => (
              <li key={k} className="flex gap-3">
                <span className="text-brand">
                  <Icon name={(['check', 'lock', 'download'] as const)[i]} />
                </span>
                <span>{t(k)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-3 rounded-xl bg-brand-tint p-5">
          <h2 className="font-heading text-xl font-bold text-brand">{t('home.sellTitle')}</h2>
          <p>{t('home.sellBody')}</p>
          <div className="mt-auto">
            <ButtonLink href="/sell" full>
              {t('home.sellCta')}
            </ButtonLink>
          </div>
        </div>
      </section>
    </div>
  );
}
