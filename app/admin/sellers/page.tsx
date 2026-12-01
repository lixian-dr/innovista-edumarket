import Link from 'next/link';
import { requireRole } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { displayMsisdn } from '@/lib/phone';
import { BUCKETS } from '@/lib/storage';
import { ActionForm, SubmitButton } from '@/components/forms';
import { StatusBadge } from '@/components/StatusBadge';
import { Card, Empty, PageTitle, inputClass } from '@/components/ui';
import { setSellerStatus } from '../actions';

const FILTERS = ['pending', 'approved', 'suspended', 'rejected'] as const;

export default async function AdminSellersPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status: s } = await searchParams;
  const status = (FILTERS as readonly string[]).includes(s ?? '') ? s! : 'pending';
  const { supabase } = await requireRole('admin', '/admin/sellers');
  const { data: sellers } = await supabase
    .from('seller_profiles')
    .select('*, profiles!seller_profiles_user_id_fkey(email, full_name), seller_documents(id, doc_type, storage_path)')
    .eq('status', status)
    .order('created_at', { ascending: status === 'pending' })
    .limit(100);

  // Short-lived links to private verification documents (storage RLS allows admins).
  const paths = (sellers ?? []).flatMap((x) => (x.seller_documents ?? []).map((d: { storage_path: string }) => d.storage_path));
  const { data: signed } = paths.length ? await supabase.storage.from(BUCKETS.documents).createSignedUrls(paths, 600) : { data: [] };
  const link = (p: string) => signed?.find((x) => x.path === p)?.signedUrl ?? undefined;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Sellers</PageTitle>
      <nav className="flex gap-2 overflow-x-auto">
        {FILTERS.map((f) => (
          <Link key={f} href={`/admin/sellers?status=${f}`} aria-current={f === status ? 'page' : undefined}
            className={`flex min-h-11 items-center rounded-full border px-4 text-sm no-underline ${f === status ? 'border-brand bg-brand font-bold text-white' : 'border-slate text-ink'}`}>
            {f}
          </Link>
        ))}
      </nav>
      {(sellers ?? []).length === 0 ? <Empty title={`No ${status} sellers.`} /> : null}
      {(sellers ?? []).map((x) => (
        <Card key={x.id} className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <strong className="text-lg">{x.display_name}</strong>
            <StatusBadge status={x.status} />
          </div>
          <dl className="grid grid-cols-[130px_1fr] gap-y-1 text-sm">
            <dt className="text-slate">Type</dt><dd>{x.seller_type}</dd>
            <dt className="text-slate">Account</dt><dd>{x.profiles?.full_name} · {x.profiles?.email}</dd>
            <dt className="text-slate">Phone</dt><dd>{displayMsisdn(x.phone)}</dd>
            <dt className="text-slate">Region</dt><dd>{x.region}</dd>
            {x.business_name ? (<><dt className="text-slate">Business</dt><dd>{x.business_name}</dd></>) : null}
            {x.tin ? (<><dt className="text-slate">TIN</dt><dd>{x.tin}</dd></>) : null}
            <dt className="text-slate">Sells</dt><dd>{(x.divisions ?? []).join(', ')}</dd>
            <dt className="text-slate">Applied</dt><dd>{formatDate(x.created_at)}</dd>
            {x.rejection_reason ? (<><dt className="text-slate">Reason</dt><dd>{x.rejection_reason}</dd></>) : null}
          </dl>
          {x.bio ? <p className="text-sm">{x.bio}</p> : null}
          <div className="text-sm">
            <strong>Documents:</strong>{' '}
            {(x.seller_documents ?? []).length === 0 ? <span className="text-danger">none uploaded</span> : (x.seller_documents as { id: string; doc_type: string; storage_path: string }[]).map((d) => (
              <a key={d.id} href={link(d.storage_path)} target="_blank" rel="noopener" className="mr-3">{d.doc_type.replace(/_/g, ' ')}</a>
            ))}
          </div>
          <ActionForm action={setSellerStatus} className="flex flex-col gap-2 border-t border-line pt-3">
            <input type="hidden" name="sellerId" value={x.id} />
            <label className="text-sm font-bold" htmlFor={`reason-${x.id}`}>Reason (shown to the seller when rejecting or suspending)</label>
            <input id={`reason-${x.id}`} name="reason" className={inputClass} />
            <div className="flex flex-wrap gap-2">
              {x.status !== 'approved' ? <SubmitButton name="status" value="approved" pendingLabel="Working…" small>Approve</SubmitButton> : null}
              {x.status === 'pending' ? <SubmitButton name="status" value="rejected" pendingLabel="Working…" variant="danger" small>Reject</SubmitButton> : null}
              {x.status === 'approved' ? <SubmitButton name="status" value="suspended" pendingLabel="Working…" variant="danger" small>Suspend</SubmitButton> : null}
            </div>
          </ActionForm>
        </Card>
      ))}
    </div>
  );
}
