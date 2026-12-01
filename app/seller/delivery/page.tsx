import { requireSeller } from '@/lib/seller';
import { getT } from '@/lib/i18n/server';
import { formatTZS } from '@/lib/format';
import { TZ_REGIONS } from '@/lib/regions';
import { ActionForm, SubmitButton } from '@/components/forms';
import { Card, Field, PageTitle, SectionTitle, inputClass } from '@/components/ui';
import { deleteDeliveryZone, saveDeliveryZone } from '../actions';

export default async function DeliveryPage() {
  const { t } = await getT();
  const { supabase, seller } = await requireSeller();
  const { data: zones } = await supabase.from('delivery_zones').select('*').eq('seller_id', seller.id).order('region');
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <PageTitle sub={t('sd.body')}>{t('sd.title')}</PageTitle>
      <Card className="p-0">
        {(zones ?? []).length === 0 ? <p className="p-4 text-slate">{t('sd.empty')}</p> : (
          <ul>
            {zones!.map((z) => (
              <li key={z.id} className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 text-sm last:border-0">
                <span><strong>{z.region === 'ALL' ? t('sd.allRegions') : z.region}</strong><br /><span className="text-slate">{t('sd.etaDays', { min: z.eta_days_min, max: z.eta_days_max })}</span></span>
                <span className="flex items-center gap-3">
                  <strong>{formatTZS(z.fee_tzs)}</strong>
                  <form action={deleteDeliveryZone}>
                    <input type="hidden" name="zoneId" value={z.id} />
                    <button type="submit" className="min-h-11 px-2 font-bold text-danger">{t('common.remove')}</button>
                  </form>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <SectionTitle>{t('sd.add')}</SectionTitle>
        <ActionForm action={saveDeliveryZone} className="grid gap-3 md:grid-cols-2" resetOnSuccess>
          <Field label={t('sd.region')} name="region">
            <select id="region" name="region" className={inputClass} defaultValue="ALL">
              <option value="ALL">{t('sd.allRegions')}</option>
              {TZ_REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </Field>
          <Field label={t('sd.fee')} name="fee"><input id="fee" name="fee" required inputMode="numeric" className={inputClass} /></Field>
          <Field label={t('sd.minDays')} name="etaMin"><input id="etaMin" name="etaMin" type="number" min={0} defaultValue={1} className={inputClass} /></Field>
          <Field label={t('sd.maxDays')} name="etaMax"><input id="etaMax" name="etaMax" type="number" min={0} defaultValue={5} className={inputClass} /></Field>
          <div className="md:col-span-2"><SubmitButton pendingLabel={t('common.working')}>{t('sd.add')}</SubmitButton></div>
        </ActionForm>
      </Card>
    </div>
  );
}
