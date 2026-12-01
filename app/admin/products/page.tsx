import Link from 'next/link';
import { requireRole } from '@/lib/auth';
import { formatBytes, formatTZS } from '@/lib/format';
import { BUCKETS, publicUrl } from '@/lib/storage';
import { ActionForm, SubmitButton } from '@/components/forms';
import { StatusBadge } from '@/components/StatusBadge';
import { Card, Empty, PageTitle, inputClass } from '@/components/ui';
import { setProductStatus } from '../actions';

const FILTERS = ['pending_review', 'published', 'rejected', 'archived', 'draft'] as const;

export default async function AdminProductsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status: s } = await searchParams;
  const status = (FILTERS as readonly string[]).includes(s ?? '') ? s! : 'pending_review';
  const { supabase } = await requireRole('admin', '/admin/products');
  const { data: products } = await supabase
    .from('products')
    .select('id, title, slug, division, price_tzs, description, status, rejection_reason, updated_at, seller_profiles(display_name), categories(name_en), digital_assets(file_name, size_bytes, version, is_current), product_previews(storage_path, file_name), product_variants(option_label, stock_qty)')
    .eq('status', status)
    .order('updated_at', { ascending: status === 'pending_review' })
    .limit(50);

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="Check each file and description before publishing. Look for copied exam papers or textbook pages.">Products</PageTitle>
      <nav className="flex gap-2 overflow-x-auto">
        {FILTERS.map((f) => (
          <Link key={f} href={`/admin/products?status=${f}`} aria-current={f === status ? 'page' : undefined}
            className={`flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm no-underline ${f === status ? 'border-brand bg-brand font-bold text-white' : 'border-slate text-ink'}`}>
            {f.replace('_', ' ')}
          </Link>
        ))}
      </nav>
      {(products ?? []).length === 0 ? <Empty title="Nothing here." /> : null}
      {(products ?? []).map((p) => {
        const asset = (p.digital_assets ?? []).find((a: { is_current: boolean }) => a.is_current) as { file_name: string; size_bytes: number; version: number } | undefined;
        return (
          <Card key={p.id} className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <strong className="text-lg">{p.title}</strong>
                <p className="text-sm text-slate">{(p.seller_profiles as { display_name?: string } | null)?.display_name} · {(p.categories as { name_en?: string } | null)?.name_en} · {formatTZS(p.price_tzs)}</p>
              </div>
              <StatusBadge status={p.status} />
            </div>
            <p className="line-clamp-4 whitespace-pre-line text-sm">{p.description}</p>
            {p.division === 'digital' ? (
              <div className="flex flex-col gap-1 text-sm">
                {asset ? <a href={`/api/downloads/${p.id}`}>Download paid file: {asset.file_name} (v{asset.version}, {formatBytes(Number(asset.size_bytes))})</a> : <span className="text-danger">No paid file uploaded</span>}
                {(p.product_previews ?? []).map((pv: { storage_path: string; file_name: string }) => (
                  <a key={pv.storage_path} href={publicUrl(BUCKETS.previews, pv.storage_path)} target="_blank" rel="noopener">Public preview: {pv.file_name}</a>
                ))}
              </div>
            ) : (
              <p className="text-sm">Options: {(p.product_variants ?? []).map((v: { option_label: string; stock_qty: number }) => `${v.option_label} (${v.stock_qty})`).join(', ') || <span className="text-danger">none</span>}</p>
            )}
            {p.status === 'published' ? <Link href={`/p/${p.slug}`} className="text-sm">View live page</Link> : null}
            <ActionForm action={setProductStatus} className="flex flex-col gap-2 border-t border-line pt-3">
              <input type="hidden" name="productId" value={p.id} />
              <label className="text-sm font-bold" htmlFor={`reason-${p.id}`}>Reason for the seller (required to reject)</label>
              <input id={`reason-${p.id}`} name="reason" className={inputClass} defaultValue={p.rejection_reason ?? ''} />
              <div className="flex flex-wrap gap-2">
                {p.status !== 'published' ? <SubmitButton name="status" value="published" pendingLabel="Working…" small>Publish</SubmitButton> : null}
                {p.status !== 'rejected' ? <SubmitButton name="status" value="rejected" pendingLabel="Working…" variant="danger" small>Reject</SubmitButton> : null}
                {p.status === 'published' ? <SubmitButton name="status" value="archived" pendingLabel="Working…" variant="secondary" small>Unpublish</SubmitButton> : null}
              </div>
            </ActionForm>
          </Card>
        );
      })}
    </div>
  );
}
