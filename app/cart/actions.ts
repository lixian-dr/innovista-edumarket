'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { getViewer } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { errorCode } from '@/lib/errors';
import { int, isUuid, str, type FormState } from '@/lib/forms';

async function ensureCart() {
  const { supabase, user } = await getViewer();
  if (!user) return null;
  await supabase.from('carts').upsert({ user_id: user.id }, { onConflict: 'user_id', ignoreDuplicates: true });
  const { data } = await supabase.from('carts').select('id').eq('user_id', user.id).single();
  return data ? { supabase, cartId: data.id as string } : null;
}

export async function addToCart(_: FormState, fd: FormData): Promise<FormState> {
  const { t } = await getT();
  const productId = str(fd, 'productId');
  const variantId = str(fd, 'variantId') || null;
  const slug = str(fd, 'slug');
  if (!isUuid(productId) || (variantId && !isUuid(variantId))) return { error: t('error.invalidInput') };

  const { user } = await getViewer();
  if (!user) redirect(`/auth/sign-in?next=${encodeURIComponent(`/p/${slug}`)}`);

  const cart = await ensureCart();
  if (!cart) return { error: t('error.generic') };
  const { supabase, cartId } = cart;

  const { data: product } = await supabase.from('products').select('id, division').eq('id', productId).eq('status', 'published').maybeSingle();
  if (!product) return { error: t('error.item_unavailable') };
  const digital = product.division === 'digital';
  if (!digital && !variantId) return { error: t('error.variant_required') };
  const qty = digital ? 1 : Math.min(Math.max(int(fd, 'quantity') ?? 1, 1), 999);

  let existing = supabase.from('cart_items').select('id, quantity').eq('cart_id', cartId).eq('product_id', productId);
  existing = variantId ? existing.eq('variant_id', variantId) : existing.is('variant_id', null);
  const { data: line } = await existing.maybeSingle();

  const { error } = line
    ? await supabase.from('cart_items').update({ quantity: digital ? 1 : Math.min(line.quantity + qty, 999) }).eq('id', line.id)
    : await supabase.from('cart_items').insert({ cart_id: cartId, product_id: productId, variant_id: digital ? null : variantId, quantity: qty });
  if (error) return { error: t(`error.${errorCode(error.message)}`) };

  revalidatePath('/', 'layout');
  return { ok: t('cart.added') };
}

export async function updateCartItem(fd: FormData) {
  const id = str(fd, 'itemId');
  const qty = int(fd, 'quantity');
  if (!isUuid(id) || qty == null) return;
  const { supabase, user } = await getViewer();
  if (!user) return;
  if (qty <= 0) await supabase.from('cart_items').delete().eq('id', id);
  else await supabase.from('cart_items').update({ quantity: Math.min(qty, 999) }).eq('id', id);
  revalidatePath('/', 'layout');
}

export async function removeCartItem(fd: FormData) {
  const id = str(fd, 'itemId');
  if (!isUuid(id)) return;
  const { supabase, user } = await getViewer();
  if (!user) return;
  await supabase.from('cart_items').delete().eq('id', id);
  revalidatePath('/', 'layout');
}

export async function toggleWishlist(fd: FormData) {
  const productId = str(fd, 'productId');
  const slug = str(fd, 'slug');
  if (!isUuid(productId)) return;
  const { supabase, user } = await getViewer();
  if (!user) redirect(`/auth/sign-in?next=${encodeURIComponent(`/p/${slug}`)}`);
  const { data } = await supabase.from('wishlist_items').select('product_id').eq('user_id', user.id).eq('product_id', productId).maybeSingle();
  if (data) await supabase.from('wishlist_items').delete().eq('user_id', user.id).eq('product_id', productId);
  else await supabase.from('wishlist_items').insert({ user_id: user.id, product_id: productId });
  revalidatePath(`/p/${slug}`);
  revalidatePath('/account/wishlist');
}

/** Puts the items of an unpaid order back into the cart so the buyer can try again. */
export async function reorderToCart(fd: FormData) {
  const orderId = str(fd, 'orderId');
  if (!isUuid(orderId)) return;
  const cart = await ensureCart();
  if (!cart) return;
  const { supabase, cartId } = cart;
  const { data: items } = await supabase.from('order_items').select('product_id, variant_id, quantity').eq('order_id', orderId);
  for (const it of items ?? []) {
    await supabase
      .from('cart_items')
      .upsert({ cart_id: cartId, product_id: it.product_id, variant_id: it.variant_id, quantity: it.quantity }, { onConflict: 'cart_id,product_id,variant_id' });
  }
  revalidatePath('/', 'layout');
  redirect('/cart');
}
