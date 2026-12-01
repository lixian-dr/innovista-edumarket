import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/server';
import { ActionForm, SubmitButton } from '@/components/forms';
import { Card, Field, PageTitle, inputClass } from '@/components/ui';
import { reportCopyright } from './actions';

export default async function CopyrightReportPage({ searchParams }: { searchParams: Promise<{ product?: string }> }) {
  const { product } = await searchParams;
  const { t } = await getT();
  const supabase = await createClient();
  const { data: p } = product
    ? await supabase.from('products').select('title, slug').eq('slug', product).maybeSingle()
    : { data: null };

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle sub={t('cr.body')}>{t('cr.title')}</PageTitle>
      <Card>
        <ActionForm action={reportCopyright}>
          <Field label={t('cr.product')} name="product">
            <input id="product" name="product" required defaultValue={p?.slug ?? ''} className={inputClass} />
          </Field>
          {p ? <p className="-mt-2 text-sm text-slate">{p.title}</p> : null}
          <Field label={t('cr.name')} name="name">
            <input id="name" name="name" required minLength={2} maxLength={120} className={inputClass} />
          </Field>
          <Field label={t('cr.email')} name="email">
            <input id="email" name="email" type="email" required className={inputClass} autoComplete="email" />
          </Field>
          <Field label={t('cr.details')} name="details">
            <textarea id="details" name="details" required minLength={20} maxLength={4000} rows={6} className={`${inputClass} py-3`} />
          </Field>
          <SubmitButton pendingLabel={t('common.working')} full>{t('cr.submit')}</SubmitButton>
        </ActionForm>
      </Card>
    </div>
  );
}
