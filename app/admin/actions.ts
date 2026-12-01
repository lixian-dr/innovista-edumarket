'use server';
import { revalidatePath } from 'next/cache';
import { requireRole } from '@/lib/auth';
import { errorCode } from '@/lib/errors';
import { int, isUuid, optStr, str, type FormState } from '@/lib/forms';
import { slugify } from '@/lib/text';

// Admin pages are English-only in v1. Every write here goes through an audited SQL function,
// except reference data (categories, levels, subjects), which RLS limits to admins.

async function admin() {
  return requireRole('admin', '/admin');
}
function result(error: { message: string } | null, ok = 'Saved.'): FormState {
  return error ? { error: `Not saved: ${errorCode(error.message).replace(/_/g, ' ')} (${error.message})` } : { ok };
}

export async function setSellerStatus(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await admin();
  const id = str(fd, 'sellerId');
  const status = str(fd, 'status');
  if (!isUuid(id) || !['approved', 'rejected', 'suspended', 'pending'].includes(status)) return { error: 'Invalid input' };
  if ((status === 'rejected' || status === 'suspended') && str(fd, 'reason').length < 3) return { error: 'Give the seller a reason.' };
  const { error } = await supabase.rpc('admin_set_seller_status', { p_seller: id, p_status: status, p_reason: optStr(fd, 'reason') });
  revalidatePath('/admin/sellers');
  return result(error, `Seller ${status}.`);
}

export async function setProductStatus(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await admin();
  const id = str(fd, 'productId');
  const status = str(fd, 'status');
  if (!isUuid(id) || !['published', 'rejected', 'archived'].includes(status)) return { error: 'Invalid input' };
  if (status === 'rejected' && str(fd, 'reason').length < 3) return { error: 'Give the seller a reason.' };
  const { error } = await supabase.rpc('admin_set_product_status', { p_product: id, p_status: status, p_reason: optStr(fd, 'reason') });
  revalidatePath('/admin/products');
  return result(error, `Product ${status}.`);
}

export async function decideRefund(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await admin();
  const id = str(fd, 'refundId');
  const decision = str(fd, 'decision');
  if (!isUuid(id) || !['approve', 'reject'].includes(decision)) return { error: 'Invalid input' };
  const { error } = await supabase.rpc('admin_decide_refund', { p_refund: id, p_approve: decision === 'approve', p_note: optStr(fd, 'note') });
  revalidatePath('/admin/refunds');
  return result(error, decision === 'approve' ? 'Refund approved. Now return the money and record the reference.' : 'Refund rejected.');
}

export async function markRefundProcessed(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await admin();
  const id = str(fd, 'refundId');
  if (!isUuid(id)) return { error: 'Invalid input' };
  const { error } = await supabase.rpc('admin_mark_refund_processed', { p_refund: id, p_reference: str(fd, 'reference') });
  revalidatePath('/admin/refunds');
  return result(error, 'Refund recorded as paid back.');
}

export async function decidePayout(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await admin();
  const id = str(fd, 'payoutId');
  const action = str(fd, 'action');
  if (!isUuid(id) || !['approve', 'reject', 'mark_paid', 'mark_failed'].includes(action)) return { error: 'Invalid input' };
  const { error } = await supabase.rpc('admin_decide_payout', { p_payout: id, p_action: action, p_reference: optStr(fd, 'reference'), p_note: optStr(fd, 'note') });
  revalidatePath('/admin/payouts');
  return result(error);
}

export async function setCommission(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await admin();
  const scope = str(fd, 'scope');
  const percent = Number(str(fd, 'percent'));
  let key = str(fd, 'scopeKey');
  if (scope === 'global') key = '*';
  if (!['global', 'division', 'category', 'seller'].includes(scope) || !Number.isFinite(percent) || percent < 0 || percent > 100 || !key) return { error: 'Invalid input' };
  if ((scope === 'category' || scope === 'seller') && !isUuid(key)) return { error: 'Choose a category or seller.' };
  const { error } = await supabase.rpc('admin_set_commission', { p_scope: scope, p_scope_key: key, p_rate_bps: Math.round(percent * 100) });
  revalidatePath('/admin/commissions');
  return result(error);
}

export async function deleteCommission(fd: FormData) {
  const { supabase } = await admin();
  const id = str(fd, 'ruleId');
  if (isUuid(id)) await supabase.rpc('admin_delete_commission', { p_rule: id });
  revalidatePath('/admin/commissions');
}

export async function setSetting(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await admin();
  const key = str(fd, 'key');
  const value = int(fd, 'value');
  if (value == null) return { error: 'Enter a whole number.' };
  const { error } = await supabase.rpc('admin_set_setting', { p_key: key, p_value: value });
  revalidatePath('/admin/commissions');
  return result(error);
}

export async function resolveComplaint(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await admin();
  const id = str(fd, 'complaintId');
  const status = str(fd, 'status');
  if (!isUuid(id) || !['under_review', 'upheld', 'rejected'].includes(status)) return { error: 'Invalid input' };
  const { error } = await supabase.rpc('admin_resolve_complaint', { p_complaint: id, p_status: status, p_note: optStr(fd, 'note') });
  revalidatePath('/admin/copyright');
  return result(error);
}

export async function setRole(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await admin();
  const id = str(fd, 'userId');
  const grant = str(fd, 'grant') === 'true';
  if (!isUuid(id)) return { error: 'Invalid input' };
  const { error } = await supabase.rpc('admin_set_role', { p_user: id, p_role: 'admin', p_grant: grant });
  revalidatePath('/admin/users');
  return result(error, grant ? 'Admin role granted.' : 'Admin role removed.');
}

export async function setReviewStatus(fd: FormData) {
  const { supabase } = await admin();
  const id = str(fd, 'reviewId');
  const status = str(fd, 'status');
  if (isUuid(id) && ['visible', 'hidden'].includes(status)) await supabase.rpc('admin_set_review_status', { p_review: id, p_status: status });
  revalidatePath('/admin/reviews');
}

export async function addCategory(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await admin();
  const division = str(fd, 'division');
  const nameEn = str(fd, 'nameEn').slice(0, 80);
  const nameSw = str(fd, 'nameSw').slice(0, 80);
  if (!['digital', 'physical_teaching', 'stationery'].includes(division) || nameEn.length < 2 || nameSw.length < 2) return { error: 'Invalid input' };
  const { error } = await supabase.from('categories').insert({ division, name_en: nameEn, name_sw: nameSw, slug: slugify(nameEn), sort_order: int(fd, 'sortOrder') ?? 100 });
  revalidatePath('/admin/categories');
  return result(error, 'Category added.');
}

export async function addSubject(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase } = await admin();
  const nameEn = str(fd, 'nameEn').slice(0, 80);
  const nameSw = str(fd, 'nameSw').slice(0, 80);
  if (nameEn.length < 2 || nameSw.length < 2) return { error: 'Invalid input' };
  const { error } = await supabase.from('subjects').insert({ code: slugify(nameEn), name_en: nameEn, name_sw: nameSw });
  revalidatePath('/admin/categories');
  return result(error, 'Subject added.');
}
