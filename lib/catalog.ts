import 'server-only';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { toPrefixQuery } from '@/lib/text';

export type Division = 'digital' | 'physical_teaching' | 'stationery';
export const DIVISIONS: Division[] = ['digital', 'physical_teaching', 'stationery'];

export type RefRow = { id: string; name_en: string; name_sw: string };
export type Category = RefRow & { slug: string; division: Division; sort_order: number };
export type Level = RefRow & { code: string; sort_order: number };
export type Subject = RefRow & { code: string };

export const getReferenceData = cache(async () => {
  const supabase = await createClient();
  const [cats, levels, subjects] = await Promise.all([
    supabase.from('categories').select('id, slug, division, name_en, name_sw, sort_order').order('sort_order'),
    supabase.from('education_levels').select('id, code, name_en, name_sw, sort_order').order('sort_order'),
    supabase.from('subjects').select('id, code, name_en, name_sw').order('name_en'),
  ]);
  return {
    categories: (cats.data ?? []) as Category[],
    levels: (levels.data ?? []) as Level[],
    subjects: (subjects.data ?? []) as Subject[],
  };
});

export type ProductCardData = {
  id: string;
  slug: string;
  title: string;
  price_tzs: number;
  division: Division;
  rating_avg: number;
  rating_count: number;
  language: string;
  image: string | null;
  sellerName: string;
};

const CARD_COLUMNS =
  'id, slug, title, price_tzs, division, rating_avg, rating_count, language, seller_id, product_images(storage_path, sort_order)';

type RawCard = {
  id: string;
  slug: string;
  title: string;
  price_tzs: number;
  division: Division;
  rating_avg: number;
  rating_count: number;
  language: string;
  seller_id: string;
  product_images: { storage_path: string; sort_order: number }[] | null;
};

async function toCards(rows: RawCard[]): Promise<ProductCardData[]> {
  if (rows.length === 0) return [];
  const supabase = await createClient();
  const sellerIds = [...new Set(rows.map((r) => r.seller_id))];
  const { data: sellers } = await supabase.from('seller_storefronts').select('id, display_name').in('id', sellerIds);
  const names = new Map<string, string>((sellers ?? []).map((s: { id: string; display_name: string }) => [s.id, s.display_name] as [string, string]));
  return rows.map((r) => {
    const imgs = [...(r.product_images ?? [])].sort((a, b) => a.sort_order - b.sort_order);
    return {
      id: r.id,
      slug: r.slug,
      title: r.title,
      price_tzs: Number(r.price_tzs),
      division: r.division,
      rating_avg: Number(r.rating_avg),
      rating_count: r.rating_count,
      language: r.language,
      image: imgs[0]?.storage_path ?? null,
      sellerName: names.get(r.seller_id) ?? '',
    };
  });
}

export type SearchFilters = {
  q?: string;
  division?: Division;
  categoryId?: string;
  levelId?: string;
  subjectId?: string;
  language?: string;
  minPrice?: number;
  maxPrice?: number;
  sellerId?: string;
  sort?: 'relevance' | 'newest' | 'price_asc' | 'price_desc' | 'rating';
  page?: number;
};

export const PAGE_SIZE = 24;

export async function searchProducts(f: SearchFilters) {
  const supabase = await createClient();
  let query = supabase.from('products').select(CARD_COLUMNS, { count: 'exact' }).eq('status', 'published');

  const tsq = f.q ? toPrefixQuery(f.q) : null;
  if (tsq) query = query.textSearch('search_vector', tsq, { config: 'simple' });
  if (f.division) query = query.eq('division', f.division);
  if (f.categoryId) query = query.eq('category_id', f.categoryId);
  if (f.levelId) query = query.eq('education_level_id', f.levelId);
  if (f.subjectId) query = query.eq('subject_id', f.subjectId);
  if (f.language) query = query.in('language', [f.language, 'both']);
  if (f.minPrice != null) query = query.gte('price_tzs', f.minPrice);
  if (f.maxPrice != null) query = query.lte('price_tzs', f.maxPrice);
  if (f.sellerId) query = query.eq('seller_id', f.sellerId);

  switch (f.sort) {
    case 'price_asc':
      query = query.order('price_tzs', { ascending: true });
      break;
    case 'price_desc':
      query = query.order('price_tzs', { ascending: false });
      break;
    case 'rating':
      query = query.order('rating_avg', { ascending: false }).order('rating_count', { ascending: false });
      break;
    case 'newest':
      query = query.order('published_at', { ascending: false });
      break;
    default:
      query = query.order('sales_count', { ascending: false }).order('published_at', { ascending: false });
  }

  const page = Math.max(1, f.page ?? 1);
  const from = (page - 1) * PAGE_SIZE;
  const { data, count, error } = await query.range(from, from + PAGE_SIZE - 1);
  if (error) throw new Error(error.message);
  return { items: await toCards((data ?? []) as RawCard[]), total: count ?? 0, page };
}

export async function productCardsByIds(ids: string[]) {
  if (ids.length === 0) return [];
  const supabase = await createClient();
  const { data } = await supabase.from('products').select(CARD_COLUMNS).in('id', ids).eq('status', 'published');
  return toCards((data ?? []) as RawCard[]);
}
