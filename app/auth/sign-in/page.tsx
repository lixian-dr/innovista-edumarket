import Link from 'next/link';
import { getT } from '@/lib/i18n/server';
import { safeNext } from '@/lib/forms';
import { ActionForm, SubmitButton } from '@/components/forms';
import { Card, Field, PageTitle, inputClass } from '@/components/ui';
import { signIn } from '../actions';

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const { t } = await getT();
  const nextPath = safeNext(next, '/account');
  return (
    <div className="mx-auto max-w-md">
      <PageTitle>{t('auth.signInTitle')}</PageTitle>
      <Card>
        <ActionForm action={signIn}>
          <input type="hidden" name="next" value={nextPath} />
          <Field label={t('auth.email')} name="email">
            <input id="email" name="email" type="email" autoComplete="email" required className={inputClass} />
          </Field>
          <Field label={t('auth.password')} name="password">
            <input id="password" name="password" type="password" autoComplete="current-password" required className={inputClass} />
          </Field>
          <SubmitButton pendingLabel={t('common.working')} full>{t('auth.signIn')}</SubmitButton>
        </ActionForm>
        <div className="mt-4 flex flex-col gap-2 text-center text-sm">
          <Link href="/auth/forgot-password">{t('auth.forgot')}</Link>
          <Link href={`/auth/sign-up?next=${encodeURIComponent(nextPath)}`} className="font-bold">{t('auth.noAccount')}</Link>
        </div>
      </Card>
    </div>
  );
}
