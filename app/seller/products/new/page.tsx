import { requireSeller } from '@/lib/seller';
import { getT } from '@/lib/i18n/server';
import { DIVISIONS, getReferenceData, type Division } from '@/lib/catalog';
import { ProductForm } from '@/components/ProductForm';
import { Card, PageTitle } from '@/components/ui';
import { createProduct } from '../../actions';

export default async function NewProductPage() {
  const { t, locale } = await getT();
  const { seller } = await requireSeller();
  const ref = await getReferenceData();
  const divisions = (seller.divisions?.length ? seller.divisions : DIVISIONS) as Division[];
  return (
    <div className="max-w-2xl">
      <PageTitle>{t('sp.new')}</PageTitle>
      <Card>
        <ProductForm t={t} locale={locale} action={createProduct} categories={ref.categories} levels={ref.levels} subjects={ref.subjects} divisions={divisions} submitLabel={t('sp.create')} />
      </Card>
    </div>
  );
}
