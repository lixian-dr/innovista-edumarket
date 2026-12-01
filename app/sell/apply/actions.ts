'use server';
import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { normaliseTzMsisdn } from '@/lib/phone';
import { isTzRegion } from '@/lib/regions';
import { uniqueSlug } from '@/lib/text';
import { optStr, str, type FormState } from '@/lib/forms';
import { BUCKETS, UPLOAD_RULES, isPathInFolder } from '@/lib/storage';
import type { UploadInput } from '@/components/FileUpload';

const DIVISIONS = ['digital', 'physical_teaching', 'stationery'];
const DOC_TYPES = ['national_id', 'business_registration', 'tin_certificate', 'other'];

export async function applyAsSeller(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const { supabase, user } = await requireUser('/sell/apply');
  const sellerType = str(fd, 'sellerType');
  const displayName = str(fd, 'displayName');
  const phone = normaliseTzMsisdn(str(fd, 'phone'));
  const region = str(fd, 'region');
  const divisions = fd.getAll('divisions').map(String).filter((d) => DIVISIONS.includes(d));
  if (fd.get('terms') !== 'on') return { error: t('apply.mustAccept') };
  if (!phone) return { error: t('error.invalidPhone') };
  if (!['individual', 'business'].includes(sellerType) || displayName.length < 2 || displayName.length > 80 || !isTzRegion(region) || divisions.length === 0) {
    return { error: t('error.invalidInput') };
  }
  const businessName = optStr(fd, 'businessName');
  const tin = optStr(fd, 'tin');
  if (sellerType === 'business' && (!businessName || !tin)) return { error: t('error.invalidInput') };

  const { error } = await supabase.from('seller_profiles').insert({
    user_id: user.id,
    seller_type: sellerType,
    display_name: displayName,
    slug: uniqueSlug(displayName),
    phone,
    region,
    bio: optStr(fd, 'bio')?.slice(0, 1000) ?? null,
    business_name: sellerType === 'business' ? businessName!.slice(0, 160) : null,
    tin: sellerType === 'business' ? tin!.slice(0, 30) : null,
    divisions,
  });
  if (error) return { error: t(error.code === '23505' ? 'error.duplicate' : 'error.generic') };
  revalidatePath('/sell/apply');
  return { ok: t('apply.pendingTitle') };
}

export async function registerSellerDocument(input: UploadInput): Promise<FormState> {
  const { t } = await getT();
  const { supabase, user } = await requireUser('/sell/apply');
  const rules = UPLOAD_RULES[BUCKETS.documents];
  const docType = input.extra.docType;
  if (!DOC_TYPES.includes(docType)) return { error: t('error.invalidInput') };
  if (!isPathInFolder(input.path, user.id)) return { error: t('error.forbidden') };
  if (!(rules.types as readonly string[]).includes(input.mime) || input.size > rules.maxBytes) return { error: t('sp.fileType') };
  const { data: seller } = await supabase.from('seller_profiles').select('id').eq('user_id', user.id).single();
  if (!seller) return { error: t('error.forbidden') };
  const { error } = await supabase.from('seller_documents').insert({ seller_id: seller.id, doc_type: docType, storage_path: input.path });
  if (error) return { error: t('error.generic') };
  revalidatePath('/sell/apply');
  return { ok: t('sp.uploaded') };
}
