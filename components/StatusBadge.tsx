import { Badge } from './ui';

const TONES: Record<string, 'success' | 'warning' | 'danger' | 'brand' | 'neutral'> = {
  // orders
  awaiting_payment: 'warning', paid: 'success', fulfilled: 'success', payment_failed: 'danger', expired: 'neutral',
  cancelled: 'neutral', partially_refunded: 'warning', refunded: 'neutral',
  // payments
  initiated: 'warning', pending: 'warning', succeeded: 'success', failed: 'danger', under_review: 'danger',
  // shipments
  packed: 'brand', dispatched: 'brand', delivered: 'success', returned: 'neutral',
  // products
  draft: 'neutral', pending_review: 'warning', published: 'success', rejected: 'danger', archived: 'neutral',
  // sellers, refunds, payouts, complaints
  approved: 'success', suspended: 'danger', requested: 'warning', processed: 'success', received: 'warning', upheld: 'danger',
  visible: 'success', hidden: 'neutral',
};

/** Status is always shown as a word, never colour alone. */
export function StatusBadge({ status, label }: { status: string; label?: string }) {
  return <Badge tone={TONES[status] ?? 'neutral'}>{label ?? status.replace(/_/g, ' ')}</Badge>;
}
