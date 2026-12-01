import { requireUser } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { displayMsisdn } from '@/lib/phone';
import { addAddress, deleteAddress } from '@/app/checkout/actions';
import { AddressForm } from '@/components/AddressForm';
import { Badge, Card, PageTitle, SectionTitle } from '@/components/ui';

export const metadata = { title: 'Delivery addresses' };

export default async function AddressesPage() {
  const { t } = await getT();
  const { supabase, user } = await requireUser('/account/addresses');
  const { data: addresses } = await supabase.from('addresses').select('*').eq('user_id', user.id).order('created_at');
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <PageTitle>{t('address.title')}</PageTitle>
      {(addresses ?? []).length === 0 ? <p className="text-slate">{t('address.empty')}</p> : null}
      {(addresses ?? []).map((a) => (
        <Card key={a.id} className="flex items-start justify-between gap-3">
          <div className="text-sm leading-6">
            <strong>{a.recipient_name}</strong> {a.is_default ? <Badge tone="brand">{t('address.default')}</Badge> : null}
            <br />
            {[a.street, a.ward, a.district, a.region].filter(Boolean).join(', ')}
            <br />
            {displayMsisdn(a.phone)}
          </div>
          <form action={deleteAddress}>
            <input type="hidden" name="addressId" value={a.id} />
            <button type="submit" className="min-h-11 px-2 text-sm font-bold text-danger">{t('common.delete')}</button>
          </form>
        </Card>
      ))}
      <Card>
        <SectionTitle>{t('checkout.addAddress')}</SectionTitle>
        <AddressForm t={t} action={addAddress} />
      </Card>
    </div>
  );
}
