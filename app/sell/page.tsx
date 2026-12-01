import { getT } from '@/lib/i18n/server';
import { ButtonLink, Card, PageTitle } from '@/components/ui';

export default async function SellPage() {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle sub={t('sell.body')}>{t('sell.title')}</PageTitle>
      <Card>
        <ol className="flex flex-col gap-4">
          {(['sell.step1', 'sell.step2', 'sell.step3'] as const).map((k, i) => (
            <li key={k} className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand font-bold text-white">{i + 1}</span>
              <span className="pt-1">{t(k)}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-sm text-slate">{t('sell.commission')}</p>
        <div className="mt-5">
          <ButtonLink href="/sell/apply" full>{t('sell.cta')}</ButtonLink>
        </div>
      </Card>
    </div>
  );
}
