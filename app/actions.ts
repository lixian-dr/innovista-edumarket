'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { isLocale, LOCALE_COOKIE } from '@/lib/i18n/core';
import { getViewer } from '@/lib/auth';
import { safeNext } from '@/lib/forms';

export async function setLocale(formData: FormData) {
  const locale = formData.get('locale');
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, { path: '/', maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' });
  const { supabase, user } = await getViewer();
  if (user) await supabase.from('profiles').update({ locale }).eq('id', user.id);
  revalidatePath('/', 'layout');
  redirect(safeNext(String(formData.get('back') ?? '/')));
}

export async function signOut() {
  const { supabase } = await getViewer();
  await supabase.auth.signOut();
  redirect('/');
}
