'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { errorCode } from '@/lib/errors';
import { normaliseTzMsisdn } from '@/lib/phone';
import { isUuid, optStr, str, type FormState } from '@/lib/forms';
import { isTzRegion } from '@/lib/regions';
import { CHANNELS, type Channel } from '@/lib/payments/types';
import { getPaymentProvider } from '@/lib/payments/server';
import { createAdminClient } from '@/lib/supabase/admin';

export async function placeOrder(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const { supabase } = await requireUser('/checkout');

  const msisdn = normaliseTzMsisdn(str(fd, 'msisdn'));
  if (!msisdn) return { error: t('error.invalidPhone') };
  const channel = str(fd, 'channel') as Channel;
  if (!CHANNELS.some((c) => c.id === channel)) return { error: t('error.invalid_channel') };
  const addressId = str(fd, 'addressId');

  // 1. Create the order in one database transaction (prices, stock, commission, totals).
  const { data, error } = await supabase.rpc('create_order', {
    p_msisdn: msisdn,
    p_channel: channel,
    p_address_id: isUuid(addressId) ? addressId : null,
  });
  if (error) return { error: t(`error.${errorCode(error.message)}`) };
  const row = (Array.isArray(data) ? data[0] : data) as { order_id: string; payment_id: string; total_tzs: number };

  // 2. Ask the provider to push the payment prompt to the buyer's phone.
  const provider = getPaymentProvider();
  const admin = createAdminClient();
  let started = false;
  try {
    // Fails fast (and loudly) if the service key is wrong, instead of leaving the
    // payment silently unassigned while the buyer waits for a prompt that never comes.
    const { error: assignError } = await admin.from('payments').update({ provider: provider.name }).eq('id', row.payment_id);
    if (assignError) throw new Error(`could not assign provider: ${assignError.message}`);

    const result = await provider.initiateCollection({
      paymentId: row.payment_id,
      amountTzs: Number(row.total_tzs),
      currency: 'TZS',
      msisdn,
      channel,
      description: 'Innovista EduMarket order',
    });
    if (result.status === 'pending') {
      const { error: refError } = await admin
        .from('payments')
        .update({ provider_reference: result.providerReference, status: 'pending' })
        .eq('id', row.payment_id);
      if (refError) throw new Error(`could not save provider reference: ${refError.message}`);
      started = true;
    } else {
      await admin.rpc('fail_payment', { p_payment_id: row.payment_id, p_reason: result.failureReason ?? 'initiation_failed' });
    }
  } catch (e) {
    console.error('payment initiation failed', { paymentId: row.payment_id, error: (e as Error).message });
    // Releases reserved stock. If the service key itself is the problem this also fails;
    // the expiry job then releases the order, and the pay page shows "could not start".
    const { error: failError } = await admin.rpc('fail_payment', { p_payment_id: row.payment_id, p_reason: 'initiation_error' });
    if (failError) console.error('fail_payment after initiation error also failed', { paymentId: row.payment_id, error: failError.message });
  }

  revalidatePath('/', 'layout');
  if (!started) redirect(`/checkout/${row.order_id}/pay?start=failed`);
  redirect(`/checkout/${row.order_id}/pay`);
}

export async function addAddress(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const { supabase, user } = await requireUser('/checkout');
  const phone = normaliseTzMsisdn(str(fd, 'phone'));
  const region = str(fd, 'region');
  const recipient = str(fd, 'recipient');
  const district = str(fd, 'district');
  if (!phone) return { error: t('error.invalidPhone') };
  if (!isTzRegion(region) || recipient.length < 2 || district.length < 2) return { error: t('error.invalidInput') };

  const { count } = await supabase.from('addresses').select('id', { count: 'exact', head: true }).eq('user_id', user.id);
  const { error } = await supabase.from('addresses').insert({
    user_id: user.id,
    recipient_name: recipient.slice(0, 120),
    phone,
    region,
    district: district.slice(0, 80),
    ward: optStr(fd, 'ward')?.slice(0, 80) ?? null,
    street: optStr(fd, 'street')?.slice(0, 160) ?? null,
    landmark: optStr(fd, 'landmark')?.slice(0, 160) ?? null,
    is_default: (count ?? 0) === 0,
  });
  if (error) return { error: t('error.generic') };
  revalidatePath('/checkout');
  revalidatePath('/account/addresses');
  return { ok: t('common.saved') };
}

export async function deleteAddress(fd: FormData) {
  const id = str(fd, 'addressId');
  if (!isUuid(id)) return;
  const { supabase } = await requireUser('/account/addresses');
  await supabase.from('addresses').delete().eq('id', id);
  revalidatePath('/account/addresses');
  revalidatePath('/checkout');
}
