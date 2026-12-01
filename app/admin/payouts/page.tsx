import { requireRole } from '@/lib/auth';
import { formatDate, formatTZS } from '@/lib/format';
import { ActionForm, SubmitButton } from '@/components/forms';
import { StatusBadge } from '@/components/StatusBadge';
import { Card, Empty, Field, PageTitle, inputClass } from '@/components/ui';
import { decidePayout } from '../actions';

export default async function AdminPayoutsPage() {
  const { supabase } = await requireRole('admin', '/admin/payouts');
  const { data: payouts } = await supabase
    .from('payouts')
    .select('id, amount_tzs, status, provider_reference, note, created_at, seller_profiles(display_name), seller_payout_accounts(method, provider, account_name, account_number)')
    .order('created_at', { ascending: false })
    .limit(100);
  type P = {
    id: string; amount_tzs: number; status: string; provider_reference: string | null; note: string | null; created_at: string;
    seller_profiles: { display_name: string } | null;
    seller_payout_accounts: { method: string; provider: string; account_name: string; account_number: string } | null;
  };

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="Approve, send the money with the provider or bank, then record the reference. Rejected or failed payouts return to the seller's balance.">Payouts</PageTitle>
      {(payouts ?? []).length === 0 ? <Empty title="No payout requests." /> : null}
      {((payouts ?? []) as unknown as P[]).map((p) => (
        <Card key={p.id} className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <strong>{p.seller_profiles?.display_name} · {formatTZS(p.amount_tzs)}</strong>
            <StatusBadge status={p.status} />
          </div>
          <p className="text-sm">{formatDate(p.created_at)} · Pay to {p.seller_payout_accounts?.provider} ({p.seller_payout_accounts?.method}) · {p.seller_payout_accounts?.account_name} · {p.seller_payout_accounts?.account_number}</p>
          {p.provider_reference ? <p className="text-sm">Reference: {p.provider_reference}</p> : null}
          {p.note ? <p className="text-sm text-slate">Note: {p.note}</p> : null}
          {p.status === 'requested' || p.status === 'approved' ? (
            <ActionForm action={decidePayout} className="flex flex-col gap-2 border-t border-line pt-3">
              <input type="hidden" name="payoutId" value={p.id} />
              {p.status === 'approved' ? <Field label="Transfer reference" name={`ref-${p.id}`}><input id={`ref-${p.id}`} name="reference" className={inputClass} /></Field> : null}
              <Field label="Note" name={`note-${p.id}`}><input id={`note-${p.id}`} name="note" className={inputClass} /></Field>
              <div className="flex flex-wrap gap-2">
                {p.status === 'requested' ? (
                  <>
                    <SubmitButton name="action" value="approve" pendingLabel="Working…" small>Approve</SubmitButton>
                    <SubmitButton name="action" value="reject" pendingLabel="Working…" variant="danger" small>Reject</SubmitButton>
                  </>
                ) : (
                  <>
                    <SubmitButton name="action" value="mark_paid" pendingLabel="Working…" small>Mark paid</SubmitButton>
                    <SubmitButton name="action" value="mark_failed" pendingLabel="Working…" variant="danger" small>Mark failed</SubmitButton>
                  </>
                )}
              </div>
            </ActionForm>
          ) : null}
        </Card>
      ))}
    </div>
  );
}
