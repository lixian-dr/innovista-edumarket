import { getT } from '@/lib/i18n/server';
import { ActionForm, SubmitButton } from '@/components/forms';
import { Card, Field, PageTitle, inputClass } from '@/components/ui';
import { requestPasswordReset } from '../actions';

export default async function ForgotPasswordPage() {
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-md">
      <PageTitle sub={t('auth.forgotBody')}>{t('auth.forgotTitle')}</PageTitle>
      <Card>
        <ActionForm action={requestPasswordReset}>
          <Field label={t('auth.email')} name="email">
            <input id="email" name="email" type="email" autoComplete="email" required className={inputClass} />
          </Field>
          <SubmitButton pendingLabel={t('common.working')} full>{t('auth.sendReset')}</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
