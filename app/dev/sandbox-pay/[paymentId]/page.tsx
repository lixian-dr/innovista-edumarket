import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { isUuid } from '@/lib/forms';
import { displayMsisdn } from '@/lib/phone';
import { isProductionDeployment } from '@/lib/payments/server';
import { Card, Notice, PageTitle, Price, buttonClass } from '@/components/ui';
import { simulatePayment } from './actions';

export const metadata = { title: 'Test payment simulator', robots: { index: false } };

/** Stands in for the buyer's phone during testing. Unavailable unless the sandbox is active. */
export default async function SandboxPayPage({ params }: { params: Promise<{ paymentId: string }> }) {
  const { paymentId } = await params;
  if ((process.env.PAYMENTS_PROVIDER ?? 'sandbox') !== 'sandbox' || isProductionDeployment() || !isUuid(paymentId)) notFound();
  const { supabase } = await requireUser(`/dev/sandbox-pay/${paymentId}`);
  const { data: payment } = await supabase
    .from('payments')
    .select('id, order_id, amount_tzs, msisdn, status, provider')
    .eq('id', paymentId)
    .maybeSingle();
  if (!payment || payment.provider !== 'sandbox') notFound();

  return (
    <div className="mx-auto max-w-md">
      <PageTitle sub="This screen plays the part of the buyer's phone. No money moves.">Test payment simulator</PageTitle>
      <Card className="flex flex-col gap-4">
        <Notice tone="warning">SANDBOX. Approving here sends a signed test callback through the real webhook code, followed by a status check.</Notice>
        <p>Request to <strong>{displayMsisdn(payment.msisdn)}</strong></p>
        <Price amount={payment.amount_tzs} className="text-3xl" />
        <p className="text-sm text-slate">Current payment status: {payment.status}</p>
        {payment.status === 'pending' ? (
          <div className="grid grid-cols-2 gap-3">
            <form action={simulatePayment}>
              <input type="hidden" name="paymentId" value={payment.id} />
              <input type="hidden" name="outcome" value="failed" />
              <button type="submit" className={buttonClass('danger', { full: true })}>Decline</button>
            </form>
            <form action={simulatePayment}>
              <input type="hidden" name="paymentId" value={payment.id} />
              <input type="hidden" name="outcome" value="succeeded" />
              <button type="submit" className={buttonClass('primary', { full: true })}>Approve with PIN</button>
            </form>
          </div>
        ) : (
          <a className={buttonClass('secondary', { full: true })} href={`/checkout/${payment.order_id}/pay`}>Back to the order</a>
        )}
      </Card>
    </div>
  );
}
