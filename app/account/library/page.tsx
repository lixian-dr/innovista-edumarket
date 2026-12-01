import Link from 'next/link';
import { requireUser } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { formatDate } from '@/lib/format';
import { ButtonLink, Empty, Icon, PageTitle } from '@/components/ui';

export const metadata = { title: 'My library' };

export default async function LibraryPage() {
  const { t, locale } = await getT();
  const { supabase, user } = await requireUser('/account/library');
  const { data: ents } = await supabase
    .from('entitlements')
    .select('id, product_id, granted_at, products(title, slug, resource_type)')
    .eq('user_id', user.id)
    .is('revoked_at', null)
    .order('granted_at', { ascending: false });

  type Ent = { id: string; product_id: string; granted_at: string; products: { title: string; slug: string; resource_type: string | null } | null };

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle>{t('account.library')}</PageTitle>
      {(ents ?? []).length === 0 ? (
        <Empty title={t('account.noLibrary')} body={t('account.libraryBody')} action={<ButtonLink href="/search?division=digital">{t('home.heroCta')}</ButtonLink>} />
      ) : (
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
          {((ents ?? []) as unknown as Ent[]).map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-4 py-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brand-tint text-brand"><Icon name="file" /></span>
              <span className="flex min-w-0 flex-1 flex-col">
                <Link href={`/p/${e.products?.slug}`} className="font-bold text-ink no-underline">{e.products?.title}</Link>
                <span className="text-sm text-slate">{[e.products?.resource_type, formatDate(e.granted_at, locale)].filter(Boolean).join(' · ')}</span>
              </span>
              <a href={`/api/downloads/${e.product_id}`} aria-label={`${t('common.download')}: ${e.products?.title ?? ''}`} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-brand text-white">
                <Icon name="download" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
