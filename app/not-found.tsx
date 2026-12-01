import { getT } from '@/lib/i18n/server';
import { ButtonLink, Empty } from '@/components/ui';

export default async function NotFound() {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-xl py-10">
      <Empty title={t('error.notFound')} body={t('error.notFoundBody')} action={<ButtonLink href="/">{t('nav.home')}</ButtonLink>} />
    </div>
  );
}
