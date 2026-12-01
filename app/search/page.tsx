import Link from 'next/link';
import type { Metadata } from 'next';
import { getT } from '@/lib/i18n/server';
import { localName } from '@/lib/i18n/core';
import { DIVISIONS, PAGE_SIZE, getReferenceData, searchProducts, type Division, type SearchFilters } from '@/lib/catalog';
import { ProductGrid } from '@/components/ProductCard';
import { Empty, PageTitle, buttonClass, inputClass } from '@/components/ui';

export const metadata: Metadata = { title: 'Marketplace' };

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';
const SORTS = ['relevance', 'newest', 'price_asc', 'price_desc', 'rating'] as const;

export default async function SearchPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const { t, locale } = await getT();
  const ref = await getReferenceData();

  const q = one(sp.q).slice(0, 100);
  const division = DIVISIONS.includes(one(sp.division) as Division) ? (one(sp.division) as Division) : undefined;
  const category = ref.categories.find((c) => c.slug === one(sp.category) && (!division || c.division === division));
  const level = ref.levels.find((l) => l.code === one(sp.level));
  const subject = ref.subjects.find((s) => s.code === one(sp.subject));
  const language = ['en', 'sw'].includes(one(sp.lang)) ? one(sp.lang) : undefined;
  const minPrice = /^\d+$/.test(one(sp.min)) ? Number(one(sp.min)) : undefined;
  const maxPrice = /^\d+$/.test(one(sp.max)) ? Number(one(sp.max)) : undefined;
  const sort = (SORTS as readonly string[]).includes(one(sp.sort)) ? (one(sp.sort) as SearchFilters['sort']) : 'relevance';
  const page = /^\d+$/.test(one(sp.page)) ? Math.max(1, Number(one(sp.page))) : 1;

  const result = await searchProducts({
    q, division, categoryId: category?.id, levelId: level?.id, subjectId: subject?.id,
    language, minPrice, maxPrice, sort, page,
  });
  const pages = Math.max(1, Math.ceil(result.total / PAGE_SIZE));

  const params = (overrides: Record<string, string | undefined>) => {
    const base: Record<string, string | undefined> = {
      q: q || undefined, division, category: category?.slug, level: level?.code, subject: subject?.code,
      lang: language, min: minPrice?.toString(), max: maxPrice?.toString(), sort: sort === 'relevance' ? undefined : sort,
      ...overrides,
    };
    const s = new URLSearchParams();
    Object.entries(base).forEach(([k, v]) => v && s.set(k, v));
    const str = s.toString();
    return str ? `/search?${str}` : '/search';
  };
  const activeFilters = [category, level, subject, language, minPrice, maxPrice].filter((x) => x !== undefined).length;
  const categories = ref.categories.filter((c) => !division || c.division === division);

  return (
    <div>
      <PageTitle>{q ? `“${q}”` : t('search.title')}</PageTitle>

      <nav aria-label={t('search.filters')} className="-mx-4 mb-4 flex overflow-x-auto border-b border-line bg-white px-4 md:mx-0 md:rounded-t-xl">
        {[undefined, ...DIVISIONS].map((d) => (
          <Link
            key={d ?? 'all'}
            href={params({ division: d, category: undefined, page: undefined })}
            aria-current={division === d ? 'page' : undefined}
            className={`flex min-h-12 shrink-0 items-center border-b-3 px-4 text-sm no-underline ${division === d ? 'border-brand font-bold text-brand' : 'border-transparent text-slate'}`}
          >
            {d ? t(`division.${d}.short`) : t('search.all')}
          </Link>
        ))}
      </nav>

      <div className="md:grid md:grid-cols-[260px_1fr] md:gap-6">
        <details className="mb-4 rounded-xl border border-line bg-white md:open:block" open={activeFilters > 0}>
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-bold text-brand">
            {t('search.filters')}
            {activeFilters ? ` (${activeFilters})` : ''}
          </summary>
          <form action="/search" className="flex flex-col gap-4 border-t border-line p-4">
            {q ? <input type="hidden" name="q" value={q} /> : null}
            {division ? <input type="hidden" name="division" value={division} /> : null}
            <label className="flex flex-col gap-1.5 text-sm font-bold">
              {t('search.category')}
              <select name="category" defaultValue={category?.slug ?? ''} className={inputClass}>
                <option value="">{t('search.allCategories')}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>{localName(c, locale)}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-bold">
              {t('search.level')}
              <select name="level" defaultValue={level?.code ?? ''} className={inputClass}>
                <option value="">{t('search.allLevels')}</option>
                {ref.levels.map((l) => (
                  <option key={l.id} value={l.code}>{localName(l, locale)}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-bold">
              {t('search.subject')}
              <select name="subject" defaultValue={subject?.code ?? ''} className={inputClass}>
                <option value="">{t('search.allSubjects')}</option>
                {ref.subjects.map((s) => (
                  <option key={s.id} value={s.code}>{localName(s, locale)}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-bold">
              {t('search.language')}
              <select name="lang" defaultValue={language ?? ''} className={inputClass}>
                <option value="">{t('search.anyLanguage')}</option>
                <option value="sw">{t('lang.sw')}</option>
                <option value="en">{t('lang.en')}</option>
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5 text-sm font-bold">
                {t('search.priceMin')}
                <input name="min" inputMode="numeric" defaultValue={minPrice ?? ''} className={inputClass} />
              </label>
              <label className="flex flex-col gap-1.5 text-sm font-bold">
                {t('search.priceMax')}
                <input name="max" inputMode="numeric" defaultValue={maxPrice ?? ''} className={inputClass} />
              </label>
            </div>
            <label className="flex flex-col gap-1.5 text-sm font-bold">
              {t('search.sort')}
              <select name="sort" defaultValue={sort} className={inputClass}>
                <option value="relevance">{t('sort.relevance')}</option>
                <option value="newest">{t('sort.newest')}</option>
                <option value="price_asc">{t('sort.priceAsc')}</option>
                <option value="price_desc">{t('sort.priceDesc')}</option>
                <option value="rating">{t('sort.rating')}</option>
              </select>
            </label>
            <button type="submit" className={buttonClass('primary', { full: true })}>{t('search.apply')}</button>
            {activeFilters ? (
              <Link href={params({ category: undefined, level: undefined, subject: undefined, lang: undefined, min: undefined, max: undefined, page: undefined })} className="text-center text-sm font-bold">
                {t('search.clear')}
              </Link>
            ) : null}
          </form>
        </details>

        <div>
          <p className="mb-3 text-sm text-slate">{t('search.results', { n: result.total })}</p>
          {result.items.length ? (
            <ProductGrid items={result.items} t={t} />
          ) : (
            <Empty title={t('search.noResults')} body={t('search.noResultsBody')} />
          )}
          {pages > 1 ? (
            <nav className="mt-6 flex items-center justify-between gap-3" aria-label={t('common.pageOf', { n: page, total: pages })}>
              {page > 1 ? <Link className={buttonClass('secondary', { small: true })} href={params({ page: String(page - 1) })}>{t('common.previous')}</Link> : <span />}
              <span className="text-sm text-slate">{t('common.pageOf', { n: page, total: pages })}</span>
              {page < pages ? <Link className={buttonClass('secondary', { small: true })} href={params({ page: String(page + 1) })}>{t('common.next')}</Link> : <span />}
            </nav>
          ) : null}
        </div>
      </div>
    </div>
  );
}
