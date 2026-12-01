import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Division } from './catalog';

export type CartLine = {
  id: string;
  productId: string;
  slug: string;
  title: string;
  division: Division;
  sellerId: string;
  variantId: string | null;
  optionLabel: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
  available: number | null; // physical stock available now; null for digital
  image: string | null;
  problem: 'unavailable' | 'not_enough' | 'owned' | null;
};

export type CartGroup = { sellerId: string; sellerName: string; lines: CartLine[]; physical: boolean };

/** Reads the cart for display. Prices here are for display only; checkout recomputes everything in SQL. */
export async function loadCart(supabase: SupabaseClient, userId: string) {
  const { data: cart } = await supabase.from('carts').select('id').eq('user_id', userId).maybeSingle();
  if (!cart) return { groups: [] as CartGroup[], lines: [] as CartLine[], subtotal: 0, hasPhysical: false, hasProblem: false };

  const { data: items } = await supabase
    .from('cart_items')
    .select('id, quantity, variant_id, product_id, products(id, slug, title, division, price_tzs, status, seller_id, product_images(storage_path, sort_order)), product_variants(id, option_label, price_tzs, stock_qty, reserved_qty)')
    .eq('cart_id', cart.id)
    .order('created_at');

  const { data: owned } = await supabase.from('entitlements').select('product_id').eq('user_id', userId).is('revoked_at', null);
  const ownedSet = new Set((owned ?? []).map((o: { product_id: string }) => o.product_id));

  type Row = {
    id: string;
    quantity: number;
    variant_id: string | null;
    product_id: string;
    products: {
      id: string; slug: string; title: string; division: Division; price_tzs: number; status: string; seller_id: string;
      product_images: { storage_path: string; sort_order: number }[] | null;
    } | null;
    product_variants: { id: string; option_label: string; price_tzs: number | null; stock_qty: number; reserved_qty: number } | null;
  };

  const lines: CartLine[] = ((items ?? []) as unknown as Row[]).map((r) => {
    const p = r.products;
    const v = r.product_variants;
    const unit = Number(v?.price_tzs ?? p?.price_tzs ?? 0);
    const available = p && p.division !== 'digital' ? (v ? Math.max(0, v.stock_qty - v.reserved_qty) : 0) : null;
    let problem: CartLine['problem'] = null;
    if (!p || p.status !== 'published') problem = 'unavailable';
    else if (p.division === 'digital' && ownedSet.has(p.id)) problem = 'owned';
    else if (available !== null && available < r.quantity) problem = available === 0 ? 'unavailable' : 'not_enough';
    const imgs = [...(p?.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order);
    return {
      id: r.id,
      productId: r.product_id,
      slug: p?.slug ?? '',
      title: p?.title ?? '',
      division: (p?.division ?? 'digital') as Division,
      sellerId: p?.seller_id ?? '',
      variantId: r.variant_id,
      optionLabel: v && v.option_label !== 'Standard' ? v.option_label : null,
      unitPrice: unit,
      quantity: r.quantity,
      lineTotal: unit * r.quantity,
      available,
      image: imgs[0]?.storage_path ?? null,
      problem,
    };
  });

  const sellerIds = [...new Set(lines.map((l) => l.sellerId).filter(Boolean))];
  const { data: sellers } = sellerIds.length
    ? await supabase.from('seller_storefronts').select('id, display_name').in('id', sellerIds)
    : { data: [] };
  const names = new Map<string, string>((sellers ?? []).map((s: { id: string; display_name: string }) => [s.id, s.display_name] as [string, string]));

  const groups: CartGroup[] = [];
  for (const l of lines) {
    let g: CartGroup | undefined = groups.find((x) => x.sellerId === l.sellerId);
    if (!g) {
      g = { sellerId: l.sellerId, sellerName: names.get(l.sellerId) ?? '', lines: [], physical: false };
      groups.push(g);
    }
    g.lines.push(l);
    if (l.division !== 'digital') g.physical = true;
  }

  return {
    groups,
    lines,
    subtotal: lines.reduce((s, l) => s + l.lineTotal, 0),
    hasPhysical: lines.some((l) => l.division !== 'digital'),
    hasProblem: lines.some((l) => l.problem !== null),
  };
}
