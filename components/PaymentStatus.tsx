'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

type Labels = Record<
  'waiting' | 'waitingBody' | 'success' | 'successBody' | 'failed' | 'failedBody' | 'expired' | 'review' | 'reviewBody' | 'viewOrder' | 'stillWaiting' | 'notStarted' | 'notStartedBody',
  string
>;

const POLL_MS = 4000;
const MAX_POLLS = 75; // about five minutes

/** Polls the server for the payment status. The browser never decides that a payment succeeded. */
export function PaymentStatus({ paymentId, orderId, initialStatus, labels }: { paymentId: string; orderId: string; initialStatus: string; labels: Labels }) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [polls, setPolls] = useState(0);
  const open = status === 'initiated' || status === 'pending';

  useEffect(() => {
    if (!open || polls >= MAX_POLLS) return;
    const id = setTimeout(async () => {
      try {
        const res = await fetch(`/api/payments/${paymentId}/status`, { cache: 'no-store' });
        if (res.ok) {
          const body = (await res.json()) as { status: string };
          setStatus(body.status);
          if (body.status === 'succeeded') router.replace(`/account/orders/${orderId}?paid=1`);
        }
      } finally {
        setPolls((n) => n + 1);
      }
    }, POLL_MS);
    return () => clearTimeout(id);
  }, [open, polls, paymentId, orderId, router]);

  const view = (() => {
    switch (status) {
      case 'succeeded':
        return { tone: 'border-success bg-success-tint', title: labels.success, body: labels.successBody };
      case 'failed':
        return { tone: 'border-danger bg-danger-tint', title: labels.failed, body: labels.failedBody };
      case 'expired':
        return { tone: 'border-danger bg-danger-tint', title: labels.expired, body: labels.failedBody };
      case 'not_started':
        return { tone: 'border-danger bg-danger-tint', title: labels.notStarted, body: labels.notStartedBody };
      case 'under_review':
        return { tone: 'border-warning bg-warning-tint', title: labels.review, body: labels.reviewBody };
      default:
        return { tone: 'border-brand bg-brand-tint', title: labels.waiting, body: polls >= MAX_POLLS ? labels.stillWaiting : labels.waitingBody };
    }
  })();

  return (
    <div role="status" aria-live="polite" className={`rounded-lg border p-4 ${view.tone}`}>
      <p className="flex items-center gap-2 font-heading text-lg font-semibold">
        {open && polls < MAX_POLLS ? <span className="h-3 w-3 animate-pulse rounded-full bg-brand" aria-hidden="true" /> : null}
        {view.title}
      </p>
      <p className="mt-1 text-sm leading-6">{view.body}</p>
      {!open ? (
        <a href={`/account/orders/${orderId}`} className="mt-3 inline-block min-h-11 content-center font-bold">
          {labels.viewOrder}
        </a>
      ) : null}
    </div>
  );
}
