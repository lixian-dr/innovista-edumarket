import { requireRole } from '@/lib/auth';
import { formatDate, formatTZS } from '@/lib/format';
import { ActionForm, SubmitButton } from '@/components/forms';
import { StatusBadge } from '@/components/StatusBadge';
import { Card, Empty, Field, PageTitle, inputClass } from '@/components/ui';
import { decideRefund, markRefundProcessed } from '../actions';

export default async function AdminRefundsPage() {
  const { supabase } = await requireRole('admin', '/admin/refunds');
  const { data: refunds } = await supabase
    .from('refunds')
    .select('id, reason, amount_tzs, status, decision_note, provider_reference, created_at, order_items(title_snapshot, fulfilment_type, orders(order_number, payments(msisdn, provider_reference, status)))')
    .order('created_at', { ascending: false })
    .limit(100);
  type R = {
    id: string; reason: string; amount_tzs: number; status: string; decision_note: string | null; provider_reference: string | null; created_at: string;
    order_items: { title_snapshot: string; fulfilment_type: string; orders: { order_number: number; payments: { msisdn: string; provider_reference: string; status: string }[] } } | null;
  };

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="Approving reverses the seller's earnings for the item and removes download access. Then return the money and record the reference.">Refunds</PageTitle>
      {(refunds ?? []).length === 0 ? <Empty title="No refund requests." /> : null}
      {((refunds ?? []) as unknown as R[]).map((r) => {
        const pay = r.order_items?.orders.payments.find((p) => p.status === 'succeeded');
        return (
          <Card key={r.id} className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <strong>Order #{r.order_items?.orders.order_number} · {r.order_items?.title_snapshot}</strong>
              <StatusBadge status={r.status} />
            </div>
            <p className="text-sm text-slate">{formatDate(r.created_at)} · {formatTZS(r.amount_tzs)} · {r.order_items?.fulfilment_type}</p>
            <p className="rounded-lg bg-surface p-3 text-sm">{r.reason}</p>
            {pay ? <p className="text-sm">Paid from {pay.msisdn}, provider reference {pay.provider_reference}</p> : null}
            {r.decision_note ? <p className="text-sm">Note: {r.decision_note}</p> : null}
            {r.provider_reference ? <p className="text-sm">Refund reference: {r.provider_reference}</p> : null}
            {r.status === 'requested' ? (
              <ActionForm action={decideRefund} className="flex flex-col gap-2 border-t border-line pt-3">
                <input type="hidden" name="refundId" value={r.id} />
                <Field label="Note" name={`note-${r.id}`}><input id={`note-${r.id}`} name="note" className={inputClass} /></Field>
                <div className="flex gap-2">
                  <SubmitButton name="decision" value="approve" pendingLabel="Working…" small>Approve refund</SubmitButton>
                  <SubmitButton name="decision" value="reject" pendingLabel="Working…" variant="danger" small>Reject</SubmitButton>
                </div>
              </ActionForm>
            ) : null}
            {r.status === 'approved' ? (
              <ActionForm action={markRefundProcessed} className="flex flex-col gap-2 border-t border-line pt-3">
                <input type="hidden" name="refundId" value={r.id} />
                <Field label="Reference of the money returned to the buyer" name={`ref-${r.id}`}><input id={`ref-${r.id}`} name="reference" required className={inputClass} /></Field>
                <SubmitButton pendingLabel="Working…" small>Record as paid back</SubmitButton>
              </ActionForm>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}
