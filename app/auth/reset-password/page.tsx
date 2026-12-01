import { getT } from '@/lib/i18n/server';
import { requireUser } from '@/lib/auth';
import { ActionForm, SubmitButton } from '@/components/forms';
import { Card, Field, PageTitle, inputClass } from '@/components/ui';
import { updatePassword } from '../actions';

export default async function ResetPasswordPage() {
  await requireUser('/auth/reset-password');
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-md">
      <PageTitle>{t('auth.resetTitle')}</PageTitle>
      <Card>
        <ActionForm action={updatePassword}>
          <Field label={t('auth.newPassword')} name="password" help={t('auth.passwordRule')}>
            <input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} className={inputClass} />
          </Field>
          <SubmitButton pendingLabel={t('common.working')} full>{t('auth.updatePassword')}</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
