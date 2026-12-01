import { requireUser } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { formatDate } from '@/lib/format';
import { TZ_REGIONS } from '@/lib/regions';
import { BUCKETS, UPLOAD_RULES } from '@/lib/storage';
import { ActionForm, SubmitButton } from '@/components/forms';
import { FileUpload } from '@/components/FileUpload';
import { ButtonLink, Card, Field, Notice, PageTitle, SectionTitle, inputClass } from '@/components/ui';
import { applyAsSeller, registerSellerDocument } from './actions';

export const metadata = { title: 'Become a seller' };

const DOC_TYPES = ['national_id', 'business_registration', 'tin_certificate', 'other'] as const;

export default async function ApplyPage() {
  const { t, locale } = await getT();
  const { supabase, user } = await requireUser('/sell/apply');
  const { data: seller } = await supabase.from('seller_profiles').select('*').eq('user_id', user.id).maybeSingle();

  if (!seller) {
    const { data: rule } = await supabase.from('commission_rules').select('rate_bps').eq('scope', 'global').eq('scope_key', '*').maybeSingle();
    return (
      <div className="mx-auto max-w-xl">
        <PageTitle>{t('apply.title')}</PageTitle>
        <Card>
          <ActionForm action={applyAsSeller} className="flex flex-col gap-5">
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 font-heading text-lg font-semibold">{t('apply.who')}</legend>
              {(['individual', 'business'] as const).map((k, i) => (
                <label key={k} className="flex gap-3 rounded-xl border border-slate p-3 has-checked:border-2 has-checked:border-brand has-checked:bg-brand-tint">
                  <input type="radio" name="sellerType" value={k} defaultChecked={i === 0} required className="mt-0.5" />
                  <span className="flex flex-col">
                    <span className="font-bold">{t(`apply.${k}`)}</span>
                    <span className="text-sm">{t(`apply.${k}Body`)}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <Field label={t('apply.shopName')} name="displayName" help={t('apply.shopNameHelp')}>
              <input id="displayName" name="displayName" required minLength={2} maxLength={80} className={inputClass} />
            </Field>
            <Field label={t('apply.phone')} name="phone">
              <input id="phone" name="phone" required inputMode="tel" placeholder="0712 345 678" className={inputClass} />
            </Field>
            <Field label={t('apply.region')} name="region">
              <select id="region" name="region" required defaultValue="" className={inputClass}>
                <option value="" disabled>{t('address.choose')}</option>
                {TZ_REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </Field>
            <Field label={t('apply.businessName')} name="businessName" optional optionalLabel={t('apply.business')}>
              <input id="businessName" name="businessName" maxLength={160} className={inputClass} />
            </Field>
            <Field label={t('apply.tin')} name="tin" optional optionalLabel={t('apply.business')}>
              <input id="tin" name="tin" maxLength={30} className={inputClass} />
            </Field>
            <Field label={t('apply.bio')} name="bio" optional optionalLabel={t('common.optional')}>
              <textarea id="bio" name="bio" rows={3} maxLength={1000} className={`${inputClass} py-3`} />
            </Field>
            <fieldset className="flex flex-col gap-1">
              <legend className="mb-2 font-heading text-lg font-semibold">{t('apply.sells')}</legend>
              {(['digital', 'physical_teaching', 'stationery'] as const).map((d) => (
                <label key={d} className="flex min-h-12 items-center gap-3">
                  <input type="checkbox" name="divisions" value={d} defaultChecked={d === 'digital'} />
                  {t(`division.${d}`)}
                </label>
              ))}
            </fieldset>
            <p className="rounded-lg bg-surface p-3 text-sm">
              {rule ? t('apply.commissionRate', { rate: (rule.rate_bps / 100).toString() }) : t('apply.commissionUnset')}
            </p>
            <label className="flex items-start gap-3 text-sm leading-6">
              <input type="checkbox" name="terms" required className="mt-1" />
              <span>{t('apply.terms')} (<a href="/legal/terms">{t('legal.terms')}</a>, <a href="/legal/copyright">{t('legal.copyright')}</a>)</span>
            </label>
            <SubmitButton pendingLabel={t('common.working')} full>{t('apply.submit')}</SubmitButton>
          </ActionForm>
        </Card>
      </div>
    );
  }

  const { data: docs } = await supabase.from('seller_documents').select('id, doc_type, created_at').eq('seller_id', seller.id).order('created_at');
  const rules = UPLOAD_RULES[BUCKETS.documents];
  const uploadLabels = {
    choose: t('sp.chooseFile'), uploading: t('sp.uploading'), uploaded: t('sp.uploaded'), failed: t('sp.uploadFailed'),
    tooBig: t('sp.fileTooBig', { max: '10 MB' }), badType: t('sp.fileType'),
  };

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <PageTitle>{seller.display_name}</PageTitle>
      {seller.status === 'approved' ? (
        <Card className="flex flex-col gap-3">
          <p className="font-heading text-lg font-semibold">{t('apply.approvedTitle')}</p>
          <ButtonLink href="/seller" full>{t('apply.goToDashboard')}</ButtonLink>
        </Card>
      ) : seller.status === 'pending' ? (
        <Notice>{t('apply.pendingTitle')}. {t('apply.pendingBody')}</Notice>
      ) : (
        <Notice tone="danger">
          {t(seller.status === 'rejected' ? 'apply.rejectedTitle' : 'apply.suspendedTitle')}
          {seller.rejection_reason ? <> · {t('apply.reason', { reason: seller.rejection_reason })}</> : null}
        </Notice>
      )}

      <Card>
        <SectionTitle>{t('apply.docsTitle')}</SectionTitle>
        <p className="mb-3 text-sm text-slate">{t('apply.docsBody')}</p>
        {(docs ?? []).length === 0 ? <p className="mb-3 text-sm">{t('apply.noDocs')}</p> : (
          <ul className="mb-4 flex flex-col gap-1 text-sm">
            {docs!.map((d) => <li key={d.id}>✓ {t(`doc.${d.doc_type as 'other'}`)} · {formatDate(d.created_at, locale)}</li>)}
          </ul>
        )}
        <div className="flex flex-col gap-4">
          {DOC_TYPES.filter((d) => seller.seller_type === 'business' || d === 'national_id' || d === 'other').map((d) => (
            <div key={d} className="flex items-center justify-between gap-3 border-t border-line pt-3">
              <span className="text-sm font-bold">{t(`doc.${d}`)}</span>
              <FileUpload bucket={BUCKETS.documents} folder={user.id} accept={rules.types} maxBytes={rules.maxBytes} register={registerSellerDocument} extra={{ docType: d }} labels={uploadLabels} />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
