import type { Category, Level, Subject, Division } from '@/lib/catalog';
import { localName, type Locale, type Translate } from '@/lib/i18n/core';
import type { FormState } from '@/lib/forms';
import { ActionForm, SubmitButton } from './forms';
import { Field, inputClass } from './ui';

type Values = {
  id?: string; division?: Division; title?: string; description?: string; price_tzs?: number; category_id?: string;
  language?: string; education_level_id?: string | null; subject_id?: string | null; resource_type?: string | null;
};

/** Product details form for create and edit. Division is fixed after creation. */
export function ProductForm({
  t, locale, action, values = {}, categories, levels, subjects, divisions, submitLabel,
}: {
  t: Translate; locale: Locale; action: (s: FormState, fd: FormData) => Promise<FormState>; values?: Values;
  categories: Category[]; levels: Level[]; subjects: Subject[]; divisions: Division[]; submitLabel: string;
}) {
  const editing = !!values.id;
  return (
    <ActionForm action={action}>
      {editing ? <input type="hidden" name="productId" value={values.id} /> : null}
      {!editing ? (
        <Field label={t('sp.division')} name="division">
          <select id="division" name="division" required defaultValue={divisions[0]} className={inputClass}>
            {divisions.map((d) => <option key={d} value={d}>{t(`division.${d}`)}</option>)}
          </select>
        </Field>
      ) : null}
      <Field label={t('sp.category')} name="categoryId">
        <select id="categoryId" name="categoryId" required defaultValue={values.category_id ?? ''} className={inputClass}>
          <option value="" disabled>—</option>
          {divisions
            .filter((d) => !editing || d === values.division)
            .map((d) => (
              <optgroup key={d} label={t(`division.${d}`)}>
                {categories.filter((c) => c.division === d).map((c) => <option key={c.id} value={c.id}>{localName(c, locale)}</option>)}
              </optgroup>
            ))}
        </select>
      </Field>
      <Field label={t('sp.name')} name="title">
        <input id="title" name="title" required minLength={3} maxLength={160} defaultValue={values.title ?? ''} className={inputClass} />
      </Field>
      <Field label={t('sp.price')} name="price" help={t('sp.priceHelp')}>
        <input id="price" name="price" required inputMode="numeric" pattern="[0-9,]+" defaultValue={values.price_tzs ?? ''} className={inputClass} />
      </Field>
      <Field label={t('sp.description')} name="description">
        <textarea id="description" name="description" rows={6} maxLength={8000} defaultValue={values.description ?? ''} className={`${inputClass} py-3`} />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={t('sp.level')} name="levelId" optional optionalLabel={t('common.optional')}>
          <select id="levelId" name="levelId" defaultValue={values.education_level_id ?? ''} className={inputClass}>
            <option value="">—</option>
            {levels.map((l) => <option key={l.id} value={l.id}>{localName(l, locale)}</option>)}
          </select>
        </Field>
        <Field label={t('sp.subject')} name="subjectId" optional optionalLabel={t('common.optional')}>
          <select id="subjectId" name="subjectId" defaultValue={values.subject_id ?? ''} className={inputClass}>
            <option value="">—</option>
            {subjects.map((s) => <option key={s.id} value={s.id}>{localName(s, locale)}</option>)}
          </select>
        </Field>
        <Field label={t('sp.language')} name="language">
          <select id="language" name="language" defaultValue={values.language ?? 'en'} className={inputClass}>
            <option value="en">{t('lang.en')}</option>
            <option value="sw">{t('lang.sw')}</option>
            <option value="both">{t('lang.both')}</option>
          </select>
        </Field>
        <Field label={t('sp.resourceType')} name="resourceType" help={t('sp.resourceTypeHelp')} optional optionalLabel={t('common.optional')}>
          <input id="resourceType" name="resourceType" maxLength={120} defaultValue={values.resource_type ?? ''} className={inputClass} />
        </Field>
      </div>
      <SubmitButton pendingLabel={t('common.working')}>{submitLabel}</SubmitButton>
    </ActionForm>
  );
}
