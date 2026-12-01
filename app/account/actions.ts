'use server';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { requireUser } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { isLocale, LOCALE_COOKIE } from '@/lib/i18n/core';
import { errorCode } from '@/lib/errors';
import { normaliseTzMsisdn } from '@/lib/phone';
import { int, isUuid, str, type FormState } from '@/lib/forms';

export async function updateProfile(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const { supabase, user } = await requireUser('/account');
  const fullName = str(fd, 'fullName').slice(0, 120);
  const phoneRaw = str(fd, 'phone');
  const phone = phoneRaw ? normaliseTzMsisdn(phoneRaw) : null;
  const locale = str(fd, 'locale');
  if (fullName.length < 2 || !isLocale(locale)) return { error: t('error.invalidInput') };
  if (phoneRaw && !phone) return { error: t('error.invalidPhone') };
  const { error } = await supabase.from('profiles').update({ full_name: fullName, phone, locale }).eq('id', user.id);
  if (error) return { error: t('error.generic') };
  (await cookies()).set(LOCALE_COOKIE, locale, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });
  revalidatePath('/', 'layout');
  return { ok: t('common.saved') };
}

export async function confirmDelivery(fd: FormData) {
  const shipmentId = str(fd, 'shipmentId');
  const orderId = str(fd, 'orderId');
  if (!isUuid(shipmentId)) return;
  const { supabase } = await requireUser('/account/orders');
  await supabase.rpc('buyer_confirm_delivery', { p_shipment: shipmentId });
  revalidatePath(`/account/orders/${orderId}`);
}

export async function requestRefund(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const itemId = str(fd, 'orderItemId');
  const reason = str(fd, 'reason');
  const orderId = str(fd, 'orderId');
  if (!isUuid(itemId) || reason.length < 5) return { error: t('error.invalidInput') };
  const { supabase } = await requireUser('/account/orders');
  const { error } = await supabase.rpc('request_refund', { p_order_item: itemId, p_reason: reason.slice(0, 1000) });
  if (error) return { error: t(`error.${errorCode(error.message)}`) };
  revalidatePath(`/account/orders/${orderId}`);
  return { ok: t('order.refundSent') };
}

export async function submitReview(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const itemId = str(fd, 'orderItemId');
  const productId = str(fd, 'productId');
  const orderId = str(fd, 'orderId');
  const rating = int(fd, 'rating');
  const body = str(fd, 'body').slice(0, 2000);
  if (!isUuid(itemId) || !isUuid(productId) || !rating || rating < 1 || rating > 5) return { error: t('error.invalidInput') };
  const { supabase, user } = await requireUser('/account/orders');
  const { error } = await supabase.from('reviews').insert({ product_id: productId, user_id: user.id, order_item_id: itemId, rating, body });
  if (error) return { error: t(`error.${errorCode(error.message)}`) };
  revalidatePath(`/account/orders/${orderId}`);
  return { ok: t('order.reviewed') };
}
