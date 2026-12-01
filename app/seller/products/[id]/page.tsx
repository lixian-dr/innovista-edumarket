import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireSeller } from '@/lib/seller';
import { getT } from '@/lib/i18n/server';
import { getReferenceData, type Division } from '@/lib/catalog';
import { formatBytes, formatTZS } from '@/lib/format';
import { isUuid } from '@/lib/forms';
import { BUCKETS, UPLOAD_RULES, productFolder, publicUrl } from '@/lib/storage';
import { ProductForm } from '@/components/ProductForm';
import { FileUpload } from '@/components/FileUpload';
import { ActionForm, SubmitButton } from '@/components/forms';
import { StatusBadge } from '@/components/StatusBadge';
import { Card, Field, Notice, PageTitle, SectionTitle, buttonClass, inputClass } from '@/components/ui';
import { addVariant, deleteDraft, deleteProductMedia, registerProductFile, setProductStatus, updateProduct, updateVariantStock } from '../../actions';

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const { t, locale } = await getT();
  const { supabase, seller } = await requireSeller();
  const { data: p } = await supabase.from('products').select('*').eq('id', id).eq('seller_id', seller.id).maybeSingle();
  if (!p) notFound();

  const [ref, assets, previews, images, variants] = await Promise.all([
    getReferenceData(),
    supabase.from('digital_assets').select('id, file_name, size_bytes, version, is_current').eq('product_id', id).order('version', { ascending: false }),
    supabase.from('product_previews').select('id, storage_path, file_name').eq('product_id', id),
    supabase.from('product_images').select('id, storage_path').eq('product_id', id).order('sort_order'),
    supabase.from('product_variants').select('id, option_label, price_tzs, stock_qty, reserved_qty').eq('product_id', id).order('created_at'),
  ]);
  const digital = p.division === 'digital';
  const current = assets.data?.find((a) => a.is_current);
  const folder = productFolder(seller.id, id);
  const labels = (max: number) => ({
    choose: t('sp.chooseFile'), uploading: t('sp.uploading'), uploaded: t('sp.uploaded'), failed: t('sp.uploadFailed'),
    tooBig: t('sp.fileTooBig', { max: formatBytes(max) }), badType: t('sp.fileType'),
  });
  const ready = digital ? !!current : (variants.data ?? []).length > 0;

  const statusButton = (status: string, label: string, variant: 'primary' | 'secondary' | 'text' = 'secondary') => (
    <form action={setProductStatus}>
      <input type="hidden" name="productId" value={p.id} />
      <input type="hidden" name="status" value={status} />
      <button type="submit" className={buttonClass(variant, { small: true, full: true })}>{label}</button>
    </form>
  );

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Link href="/seller/products" className="text-sm font-bold">← {t('sp.title')}</Link>
      <PageTitle>{p.title} <StatusBadge status={p.status} label={t(`pstatus.${p.status as 'draft'}`)} /></PageTitle>
      {p.status === 'rejected' && p.rejection_reason ? <Notice tone="danger">{t('sp.rejectedReason', { reason: p.rejection_reason })}</Notice> : null}
      {p.status === 'published' ? <Notice tone="warning">{t('sp.reviewWarning')}</Notice> : null}

      <Card className="flex flex-col gap-3">
        {(p.status === 'draft' || p.status === 'rejected') ? (
          <>
            {!ready ? <p className="text-sm text-warning">{t(digital ? 'error.publish_requires_file' : 'error.publish_requires_variant')}</p> : null}
            {statusButton('pending_review', t('sp.submitReview'), 'primary')}
          </>
        ) : null}
        {p.status === 'published' || p.status === 'pending_review' ? statusButton('archived', t('sp.archive')) : null}
        {p.status === 'archived' || p.status === 'pending_review' ? statusButton('draft', t('sp.backToDraft'), 'text') : null}
        {p.status === 'published' ? <Link href={`/p/${p.slug}`} className="text-center text-sm font-bold">{t('common.view')}</Link> : null}
      </Card>

      <Card>
        <ProductForm
          t={t} locale={locale} action={updateProduct} values={p} categories={ref.categories} levels={ref.levels} subjects={ref.subjects}
          divisions={[p.division as Division]} submitLabel={t('sp.saveDetails')}
        />
      </Card>

      {digital ? (
        <Card className="flex flex-col gap-5">
          <SectionTitle>{t('sp.files')}</SectionTitle>
          <div className="flex flex-col gap-2">
            <h3 className="font-bold">{t('sp.mainFile')}</h3>
            <p className="text-sm text-slate">{t('sp.mainFileHelp')}</p>
            <p className="text-sm">{current ? `${t('sp.currentFile', { name: current.file_name, v: current.version })} · ${formatBytes(Number(current.size_bytes))}` : t('sp.noFile')}</p>
            {current ? <a href={`/api/downloads/${p.id}`} className="text-sm font-bold">{t('common.download')}</a> : null}
            <FileUpload bucket={BUCKETS.assets} folder={folder} accept={UPLOAD_RULES[BUCKETS.assets].types} maxBytes={UPLOAD_RULES[BUCKETS.assets].maxBytes} register={registerProductFile} extra={{ productId: p.id, kind: 'asset' }} labels={labels(UPLOAD_RULES[BUCKETS.assets].maxBytes)} />
          </div>
          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <h3 className="font-bold">{t('sp.previews')}</h3>
            <p className="text-sm text-slate">{t('sp.previewsHelp')}</p>
            <ul className="flex flex-col gap-1 text-sm">
              {(previews.data ?? []).map((pv) => (
                <li key={pv.id} className="flex items-center justify-between gap-2">
                  <a href={publicUrl(BUCKETS.previews, pv.storage_path)} target="_blank" rel="noopener">{pv.file_name}</a>
                  <form action={deleteProductMedia}>
                    <input type="hidden" name="mediaId" value={pv.id} /><input type="hidden" name="kind" value="preview" /><input type="hidden" name="productId" value={p.id} />
                    <button type="submit" className="min-h-11 px-2 font-bold text-danger">{t('common.remove')}</button>
                  </form>
                </li>
              ))}
            </ul>
            <FileUpload bucket={BUCKETS.previews} folder={folder} accept={UPLOAD_RULES[BUCKETS.previews].types} maxBytes={UPLOAD_RULES[BUCKETS.previews].maxBytes} register={registerProductFile} extra={{ productId: p.id, kind: 'preview' }} labels={labels(UPLOAD_RULES[BUCKETS.previews].maxBytes)} />
          </div>
        </Card>
      ) : (
        <Card className="flex flex-col gap-3">
          <SectionTitle>{t('sp.variants')}</SectionTitle>
          <p className="text-sm text-slate">{t('sp.variantsHelp')}</p>
          <ul className="flex flex-col divide-y divide-line">
            {(variants.data ?? []).map((v) => (
              <li key={v.id} className="flex flex-wrap items-end justify-between gap-3 py-3">
                <div className="text-sm">
                  <strong>{v.option_label}</strong> · {formatTZS(v.price_tzs ?? p.price_tzs)}
                  <br /><span className="text-slate">{t('sp.reserved')}: {v.reserved_qty}</span>
                </div>
                <form action={updateVariantStock} className="flex items-end gap-2">
                  <input type="hidden" name="variantId" value={v.id} /><input type="hidden" name="productId" value={p.id} />
                  <label className="flex flex-col gap-1 text-xs font-bold">
                    {t('sp.stock')}
                    <input name="stock" type="number" min={v.reserved_qty} defaultValue={v.stock_qty} className={`${inputClass} w-24`} />
                  </label>
                  <button type="submit" className={buttonClass('secondary', { small: true })}>{t('common.save')}</button>
                </form>
              </li>
            ))}
          </ul>
          <details open={(variants.data ?? []).length === 0}>
            <summary className="flex min-h-11 cursor-pointer items-center font-bold text-brand">{t('sp.addOption')}</summary>
            <ActionForm action={addVariant} className="mt-2 grid gap-3 md:grid-cols-3" resetOnSuccess>
              <input type="hidden" name="productId" value={p.id} />
              <Field label={t('sp.option')} name="optionLabel"><input id="optionLabel" name="optionLabel" placeholder="Standard" className={inputClass} /></Field>
              <Field label={t('sp.stock')} name="stock"><input id="stock" name="stock" type="number" min={0} required className={inputClass} /></Field>
              <Field label={t('sp.optionPrice')} name="vprice"><input id="vprice" name="price" inputMode="numeric" className={inputClass} /></Field>
              <div className="md:col-span-3"><SubmitButton pendingLabel={t('common.working')} variant="secondary">{t('sp.addOption')}</SubmitButton></div>
            </ActionForm>
          </details>
        </Card>
      )}

      <Card className="flex flex-col gap-3">
        <SectionTitle>{t('sp.images')}</SectionTitle>
        <p className="text-sm text-slate">{t('sp.imagesHelp')}</p>
        <div className="flex flex-wrap gap-3">
          {(images.data ?? []).map((img) => (
            <div key={img.id} className="flex flex-col items-center gap-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={publicUrl(BUCKETS.images, img.storage_path)} alt="" className="h-24 w-24 rounded-lg object-cover" />
              <form action={deleteProductMedia}>
                <input type="hidden" name="mediaId" value={img.id} /><input type="hidden" name="kind" value="image" /><input type="hidden" name="productId" value={p.id} />
                <button type="submit" className="min-h-11 px-2 text-sm font-bold text-danger">{t('common.remove')}</button>
              </form>
            </div>
          ))}
        </div>
        <FileUpload bucket={BUCKETS.images} folder={folder} accept={UPLOAD_RULES[BUCKETS.images].types} maxBytes={UPLOAD_RULES[BUCKETS.images].maxBytes} register={registerProductFile} extra={{ productId: p.id, kind: 'image' }} labels={labels(UPLOAD_RULES[BUCKETS.images].maxBytes)} />
      </Card>

      {p.status === 'draft' || p.status === 'rejected' ? (
        <form action={deleteDraft}>
          <input type="hidden" name="productId" value={p.id} />
          <SubmitButton pendingLabel={t('common.working')} variant="danger" small>{t('sp.deleteDraft')}</SubmitButton>
        </form>
      ) : null}
    </div>
  );
}
