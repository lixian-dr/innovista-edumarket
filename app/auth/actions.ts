'use server';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/server';
import { isLocale } from '@/lib/i18n/core';
import { safeNext, str, type FormState } from '@/lib/forms';

const site = () => process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
const emailOk = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) && e.length <= 200;

export async function signIn(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const email = str(fd, 'email').toLowerCase();
  const password = String(fd.get('password') ?? '');
  if (!emailOk(email) || !password) return { error: t('auth.invalid') };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: t('auth.invalid') };
  redirect(safeNext(str(fd, 'next'), '/account'));
}

export async function signUp(_: FormState, fd: FormData): Promise<FormState> {
  const { t, locale } = await getT();
  const email = str(fd, 'email').toLowerCase();
  const password = String(fd.get('password') ?? '');
  const fullName = str(fd, 'fullName').slice(0, 120);
  const chosen = str(fd, 'locale');
  if (!emailOk(email) || fullName.length < 2) return { error: t('error.invalidInput') };
  if (password.length < 8) return { error: t('auth.passwordRule') };
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName, locale: isLocale(chosen) ? chosen : locale },
      emailRedirectTo: `${site()}/auth/callback?next=/account`,
    },
  });
  // Same response whether or not the email already exists, so accounts cannot be enumerated.
  if (error && !/registered|exists/i.test(error.message)) return { error: t('error.generic') };
  return { ok: t('auth.checkEmail') };
}

export async function requestPasswordReset(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const email = str(fd, 'email').toLowerCase();
  if (emailOk(email)) {
    const supabase = await createClient();
    await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${site()}/auth/callback?next=/auth/reset-password` });
  }
  return { ok: t('auth.resetSent') };
}

export async function updatePassword(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const password = String(fd.get('password') ?? '');
  if (password.length < 8) return { error: t('auth.passwordRule') };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: t('error.generic') };
  redirect('/account');
}
