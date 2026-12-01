import { ActionForm, SubmitButton } from './forms';
import { Field, inputClass } from './ui';
import { TZ_REGIONS } from '@/lib/regions';
import type { Translate } from '@/lib/i18n/core';
import type { FormState } from '@/lib/forms';

export function AddressForm({ t, action }: { t: Translate; action: (s: FormState, fd: FormData) => Promise<FormState> }) {
  return (
    <ActionForm action={action} resetOnSuccess>
      <Field label={t('address.recipient')} name="recipient">
        <input id="recipient" name="recipient" required minLength={2} autoComplete="name" className={inputClass} />
      </Field>
      <Field label={t('address.phone')} name="phone">
        <input id="phone" name="phone" required inputMode="tel" autoComplete="tel" placeholder="0712 345 678" className={inputClass} />
      </Field>
      <Field label={t('address.region')} name="region">
        <select id="region" name="region" required defaultValue="" className={inputClass}>
          <option value="" disabled>{t('address.choose')}</option>
          {TZ_REGIONS.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </Field>
      <Field label={t('address.district')} name="district">
        <input id="district" name="district" required minLength={2} className={inputClass} />
      </Field>
      <Field label={t('address.ward')} name="ward" optional optionalLabel={t('common.optional')}>
        <input id="ward" name="ward" className={inputClass} />
      </Field>
      <Field label={t('address.street')} name="street" optional optionalLabel={t('common.optional')}>
        <input id="street" name="street" className={inputClass} />
      </Field>
      <Field label={t('address.landmark')} name="landmark" optional optionalLabel={t('common.optional')}>
        <input id="landmark" name="landmark" className={inputClass} />
      </Field>
      <SubmitButton pendingLabel={t('common.working')} variant="secondary" full>{t('address.save')}</SubmitButton>
    </ActionForm>
  );
}
