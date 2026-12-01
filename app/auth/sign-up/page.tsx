import Link from 'next/link';
import { getT } from '@/lib/i18n/server';
import { ActionForm, SubmitButton } from '@/components/forms';
import { Card, Field, PageTitle, inputClass } from '@/components/ui';
import { signUp } from '../actions';

export default async function SignUpPage() {
  const { t, locale } = await getT();
  return (
    <div className="mx-auto max-w-md">
      <PageTitle>{t('auth.signUpTitle')}</PageTitle>
      <Card>
        <ActionForm action={signUp}>
          <Field label={t('auth.fullName')} name="fullName">
            <input id="fullName" name="fullName" autoComplete="name" required minLength={2} maxLength={120} className={inputClass} />
          </Field>
          <Field label={t('auth.email')} name="email">
            <input id="email" name="email" type="email" autoComplete="email" required className={inputClass} />
          </Field>
          <Field label={t('auth.password')} name="password" help={t('auth.passwordRule')}>
            <input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} className={inputClass} />
          </Field>
          <Field label={t('auth.preferredLanguage')} name="locale">
            <select id="locale" name="locale" defaultValue={locale} className={inputClass}>
              <option value="sw">{t('lang.sw')}</option>
              <option value="en">{t('lang.en')}</option>
            </select>
          </Field>
          <SubmitButton pendingLabel={t('common.working')} full>{t('auth.signUp')}</SubmitButton>
        </ActionForm>
        <p className="mt-4 text-center text-sm">
          <Link href="/auth/sign-in" className="font-bold">{t('auth.haveAccount')}</Link>
        </p>
      </Card>
    </div>
  );
}
