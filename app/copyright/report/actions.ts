'use server';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/i18n/server';
import { str, type FormState } from '@/lib/forms';

export async function reportCopyright(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const supabase = await createClient();
  // Accept a product slug or a full product URL.
  const raw = str(fd, 'product');
  const slug = raw.split('/p/').pop()?.split(/[?#/]/)[0] ?? '';
  const name = str(fd, 'name');
  const email = str(fd, 'email');
  const details = str(fd, 'details');
  if (name.length < 2 || details.length < 20 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: t('error.invalidInput') };

  const { data: product } = await supabase.from('products').select('id').eq('slug', slug).maybeSingle();
  if (!product) return { error: t('cr.notFound') };

  const { error } = await supabase.from('copyright_complaints').insert({
    product_id: product.id,
    complainant_name: name.slice(0, 120),
    complainant_email: email.slice(0, 200),
    claim_details: details.slice(0, 4000),
  });
  if (error) return { error: t('error.generic') };
  return { ok: t('cr.thanks') };
}
