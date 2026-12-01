'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireSeller } from '@/lib/seller';
import { getT } from '@/lib/i18n/server';
import { errorCode } from '@/lib/errors';
import { uniqueSlug } from '@/lib/text';
import { isTzRegion } from '@/lib/regions';
import { int, isUuid, optStr, str, type FormState } from '@/lib/forms';
import { BUCKETS, UPLOAD_RULES, isPathInFolder, productFolder } from '@/lib/storage';
import type { UploadInput } from '@/components/FileUpload';

const DIVISIONS = ['digital', 'physical_teaching', 'stationery'];
const LANGS = ['en', 'sw', 'both'];

async function fail(code: string | undefined | null): Promise<FormState> {
  const { t } = await getT();
  return { error: t(`error.${errorCode(code)}`) };
}

function productFields(fd: FormData) {
  return {
    title: str(fd, 'title').slice(0, 160),
    description: str(fd, 'description').slice(0, 8000),
    price_tzs: int(fd, 'price'),
    category_id: str(fd, 'categoryId'),
    language: str(fd, 'language'),
    education_level_id: isUuid(str(fd, 'levelId')) ? str(fd, 'levelId') : null,
    subject_id: isUuid(str(fd, 'subjectId')) ? str(fd, 'subjectId') : null,
    resource_type: optStr(fd, 'resourceType')?.slice(0, 120) ?? null,
  };
}

export async function createProduct(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const { supabase, seller } = await requireSeller();
  const division = str(fd, 'division');
  const f = productFields(fd);
  if (!DIVISIONS.includes(division) || f.title.length < 3 || !f.price_tzs || f.price_tzs <= 0 || !isUuid(f.category_id) || !LANGS.includes(f.language)) {
    return { error: t('error.invalidInput') };
  }
  const { data, error } = await supabase
    .from('products')
    .insert({ ...f, seller_id: seller.id, division, slug: uniqueSlug(f.title), status: 'draft' })
    .select('id')
    .single();
  if (error) return fail(error.message);
  redirect(`/seller/products/${data.id}`);
}

export async function updateProduct(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const { supabase } = await requireSeller();
  const id = str(fd, 'productId');
  const f = productFields(fd);
  if (!isUuid(id) || f.title.length < 3 || !f.price_tzs || f.price_tzs <= 0 || !isUuid(f.category_id) || !LANGS.includes(f.language)) {
    return { error: t('error.invalidInput') };
  }
  const { data: current } = await supabase.from('products').select('status').eq('id', id).single();
  // A live product cannot stay live while being edited (enforced by RLS too): it goes back to review.
  const status = current?.status === 'published' ? 'pending_review' : current?.status === 'rejected' ? 'draft' : current?.status;
  const { error } = await supabase.from('products').update({ ...f, status }).eq('id', id);
  if (error) return fail(error.message);
  revalidatePath(`/seller/products/${id}`);
  return { ok: t('common.saved') };
}

export async function setProductStatus(fd: FormData) {
  const { supabase } = await requireSeller();
  const id = str(fd, 'productId');
  const status = str(fd, 'status');
  if (!isUuid(id) || !['draft', 'pending_review', 'archived'].includes(status)) return;
  await supabase.from('products').update({ status }).eq('id', id);
  revalidatePath(`/seller/products/${id}`);
  revalidatePath('/seller/products');
}

export async function deleteDraft(fd: FormData) {
  const { supabase } = await requireSeller();
  const id = str(fd, 'productId');
  if (!isUuid(id)) return;
  const { error } = await supabase.from('products').delete().eq('id', id);
  if (!error) redirect('/seller/products');
}

export async function registerProductFile(input: UploadInput): Promise<FormState> {
  const { t } = await getT();
  const { supabase, seller } = await requireSeller();
  const productId = input.extra.productId;
  const kind = input.extra.kind as 'asset' | 'preview' | 'image';
  if (!isUuid(productId) || !['asset', 'preview', 'image'].includes(kind)) return { error: t('error.invalidInput') };
  const bucket = kind === 'asset' ? BUCKETS.assets : kind === 'preview' ? BUCKETS.previews : BUCKETS.images;
  const rules = UPLOAD_RULES[bucket];
  if (!(rules.types as readonly string[]).includes(input.mime)) return { error: t('sp.fileType') };
  if (input.size > rules.maxBytes) return { error: t('sp.fileTooBig', { max: `${rules.maxBytes / 1024 / 1024} MB` }) };
  if (!isPathInFolder(input.path, productFolder(seller.id, productId))) return { error: t('error.forbidden') };

  const { data: product } = await supabase.from('products').select('id, status, division').eq('id', productId).single();
  if (!product) return { error: t('error.forbidden') };
  if (kind !== 'image' && product.division !== 'digital') return { error: t('error.invalidInput') };

  const { error } =
    kind === 'asset'
      ? await supabase.from('digital_assets').insert({ product_id: productId, storage_path: input.path, file_name: input.fileName, mime_type: input.mime, size_bytes: input.size })
      : kind === 'preview'
        ? await supabase.from('product_previews').insert({ product_id: productId, storage_path: input.path, file_name: input.fileName })
        : await supabase.from('product_images').insert({ product_id: productId, storage_path: input.path, sort_order: Date.now() % 1_000_000 });
  if (error) return fail(error.message);

  // A new paid file on a live product must be reviewed again.
  if (kind === 'asset' && product.status === 'published') await supabase.from('products').update({ status: 'pending_review' }).eq('id', productId);
  revalidatePath(`/seller/products/${productId}`);
  return { ok: t('sp.uploaded') };
}

export async function deleteProductMedia(fd: FormData) {
  const { supabase } = await requireSeller();
  const id = str(fd, 'mediaId');
  const kind = str(fd, 'kind');
  const productId = str(fd, 'productId');
  if (!isUuid(id) || !isUuid(productId)) return;
  const table = kind === 'preview' ? 'product_previews' : kind === 'image' ? 'product_images' : null;
  if (!table) return;
  const { data } = await supabase.from(table).delete().eq('id', id).select('storage_path').maybeSingle();
  if (data?.storage_path) await supabase.storage.from(kind === 'preview' ? BUCKETS.previews : BUCKETS.images).remove([data.storage_path]);
  revalidatePath(`/seller/products/${productId}`);
}

export async function addVariant(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const { supabase } = await requireSeller();
  const productId = str(fd, 'productId');
  const label = str(fd, 'optionLabel').slice(0, 80) || 'Standard';
  const stock = int(fd, 'stock');
  const priceRaw = str(fd, 'price');
  const price = priceRaw ? int(fd, 'price') : null;
  if (!isUuid(productId) || stock == null || (priceRaw && (!price || price <= 0))) return { error: t('error.invalidInput') };
  const { error } = await supabase.from('product_variants').insert({ product_id: productId, option_label: label, stock_qty: stock, price_tzs: price, sku: optStr(fd, 'sku')?.slice(0, 60) ?? null });
  if (error) return fail(error.message);
  revalidatePath(`/seller/products/${productId}`);
  return { ok: t('common.saved') };
}

export async function updateVariantStock(fd: FormData) {
  const { supabase } = await requireSeller();
  const id = str(fd, 'variantId');
  const productId = str(fd, 'productId');
  const stock = int(fd, 'stock');
  if (!isUuid(id) || stock == null) return;
  await supabase.from('product_variants').update({ stock_qty: stock }).eq('id', id);
  revalidatePath(`/seller/products/${productId}`);
}

export async function updateShipment(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const { supabase } = await requireSeller();
  const id = str(fd, 'shipmentId');
  const status = str(fd, 'status');
  if (!isUuid(id) || !['packed', 'dispatched', 'delivered'].includes(status)) return { error: t('error.invalidInput') };
  const { error } = await supabase.rpc('seller_update_shipment', {
    p_shipment: id,
    p_status: status,
    p_carrier: optStr(fd, 'carrier')?.slice(0, 80) ?? null,
    p_tracking_ref: optStr(fd, 'trackingRef')?.slice(0, 80) ?? null,
  });
  if (error) return fail(error.message);
  revalidatePath('/seller/orders');
  return { ok: t('common.saved') };
}

export async function addPayoutAccount(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const { supabase, seller } = await requireSeller();
  const method = str(fd, 'method');
  const provider = str(fd, 'provider').slice(0, 60);
  const accountName = str(fd, 'accountName').slice(0, 120);
  const accountNumber = str(fd, 'accountNumber').replace(/\s/g, '').slice(0, 40);
  if (!['mobile_money', 'bank'].includes(method) || provider.length < 2 || accountName.length < 2 || accountNumber.length < 5) return { error: t('error.invalidInput') };
  const { count } = await supabase.from('seller_payout_accounts').select('id', { count: 'exact', head: true }).eq('seller_id', seller.id);
  const { error } = await supabase.from('seller_payout_accounts').insert({ seller_id: seller.id, method, provider, account_name: accountName, account_number: accountNumber, is_default: (count ?? 0) === 0 });
  if (error) return fail(error.message);
  revalidatePath('/seller/earnings');
  return { ok: t('common.saved') };
}

export async function requestPayout(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const { supabase } = await requireSeller();
  const amount = int(fd, 'amount');
  const accountId = str(fd, 'accountId');
  if (!amount || !isUuid(accountId)) return { error: t('error.invalidInput') };
  const { error } = await supabase.rpc('seller_request_payout', { p_amount_tzs: amount, p_account: accountId });
  if (error) return fail(error.message);
  revalidatePath('/seller/earnings');
  revalidatePath('/seller');
  return { ok: t('se.payoutSent') };
}

export async function saveDeliveryZone(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const { supabase, seller } = await requireSeller();
  const region = str(fd, 'region');
  const fee = int(fd, 'fee');
  const min = int(fd, 'etaMin') ?? 1;
  const max = int(fd, 'etaMax') ?? 5;
  if ((region !== 'ALL' && !isTzRegion(region)) || fee == null || max < min || max > 60) return { error: t('error.invalidInput') };
  const { error } = await supabase
    .from('delivery_zones')
    .upsert({ seller_id: seller.id, region, fee_tzs: fee, eta_days_min: min, eta_days_max: max }, { onConflict: 'seller_id,region' });
  if (error) return fail(error.message);
  revalidatePath('/seller/delivery');
  return { ok: t('common.saved') };
}

export async function deleteDeliveryZone(fd: FormData) {
  const { supabase } = await requireSeller();
  const id = str(fd, 'zoneId');
  if (!isUuid(id)) return;
  await supabase.from('delivery_zones').delete().eq('id', id);
  revalidatePath('/seller/delivery');
}

export async function replyToReview(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const { supabase } = await requireSeller();
  const id = str(fd, 'reviewId');
  if (!isUuid(id)) return { error: t('error.invalidInput') };
  const { error } = await supabase.rpc('seller_reply_review', { p_review: id, p_reply: str(fd, 'reply') });
  if (error) return fail(error.message);
  revalidatePath('/seller/reviews');
  return { ok: t('common.saved') };
}
