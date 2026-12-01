import { requireRole } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { ActionForm, SubmitButton } from '@/components/forms';
import { StatusBadge } from '@/components/StatusBadge';
import { Card, Empty, Field, PageTitle, inputClass } from '@/components/ui';
import { resolveComplaint } from '../actions';

export default async function CopyrightPage() {
  const { supabase } = await requireRole('admin', '/admin/copyright');
  const { data: complaints } = await supabase
    .from('copyright_complaints')
    .select('id, complainant_name, complainant_email, claim_details, status, resolution_note, created_at, products(id, title, slug, status, seller_profiles(display_name))')
    .order('created_at', { ascending: false })
    .limit(100);
  type C = {
    id: string; complainant_name: string; complainant_email: string; claim_details: string; status: string; resolution_note: string | null; created_at: string;
    products: { id: string; title: string; slug: string; status: string; seller_profiles: { display_name: string } | null } | null;
  };
  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="Start review to hide the product at once. Uphold keeps it removed; reject restores it.">Copyright complaints</PageTitle>
      {(complaints ?? []).length === 0 ? <Empty title="No complaints." /> : null}
      {((complaints ?? []) as unknown as C[]).map((c) => (
        <Card key={c.id} className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <strong>{c.products?.title}</strong>
            <StatusBadge status={c.status} />
          </div>
          <p className="text-sm text-slate">Seller: {c.products?.seller_profiles?.display_name} · product status {c.products?.status} · {formatDate(c.created_at)}</p>
          <p className="text-sm">From {c.complainant_name} · <a href={`mailto:${c.complainant_email}`}>{c.complainant_email}</a></p>
          <p className="whitespace-pre-line rounded-lg bg-surface p-3 text-sm">{c.claim_details}</p>
          {c.products ? <a href={`/api/downloads/${c.products.id}`} className="text-sm">Download the seller&apos;s file to compare</a> : null}
          {c.resolution_note ? <p className="text-sm">Resolution: {c.resolution_note}</p> : null}
          {c.status === 'received' || c.status === 'under_review' ? (
            <ActionForm action={resolveComplaint} className="flex flex-col gap-2 border-t border-line pt-3">
              <input type="hidden" name="complaintId" value={c.id} />
              <Field label="Note" name={`note-${c.id}`}><input id={`note-${c.id}`} name="note" className={inputClass} /></Field>
              <div className="flex flex-wrap gap-2">
                {c.status === 'received' ? <SubmitButton name="status" value="under_review" pendingLabel="Working…" variant="secondary" small>Start review (hide product)</SubmitButton> : null}
                <SubmitButton name="status" value="upheld" pendingLabel="Working…" variant="danger" small>Uphold (remove product)</SubmitButton>
                <SubmitButton name="status" value="rejected" pendingLabel="Working…" small>Reject complaint</SubmitButton>
              </div>
            </ActionForm>
          ) : null}
        </Card>
      ))}
    </div>
  );
}
