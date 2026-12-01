import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import { getT } from '@/lib/i18n/server';
import { isUuid } from '@/lib/forms';
import { displayMsisdn } from '@/lib/phone';
import { Card, PageTitle, Price, buttonClass } from '@/components/ui';
import { PaymentStatus } from '@/components/PaymentStatus';
import { reorderToCart } from '@/app/cart/actions';

export const metadata = { title: 'Confirm payment' };

export default async function PayPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  if (!isUuid(orderId)) notFound();
  const { t } = await getT();
  const { supabase } = await requireUser(`/checkout/${orderId}/pay`);

  const { data: order } = await supabase.from('orders').select('id, order_number, total_tzs, status').eq('id', orderId).maybeSingle();
  if (!order) notFound();
  const { data: payment } = await supabase
    .from('payments')
    .select('id, status, msisdn, provider')
    .eq('order_id', orderId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!payment) notFound();

  const sandbox = payment.provider === 'sandbox';

  return (
    <div className="mx-auto max-w-md">
      <PageTitle sub={t('pay.order', { n: order.order_number })}>{t('pay.title')}</PageTitle>
      <Card className="flex flex-col gap-4">
        <Price amount={order.total_tzs} className="text-3xl" />
        <PaymentStatus
          paymentId={payment.id}
          orderId={order.id}
          initialStatus={payment.status}
          labels={{
            waiting: t('pay.waiting'),
            waitingBody: t('pay.waitingBody', { phone: displayMsisdn(payment.msisdn) }),
            success: t('pay.success'),
            successBody: t('pay.successBody'),
            failed: t('pay.failed'),
            failedBody: t('pay.failedBody'),
            expired: t('pay.expired'),
            review: t('pay.review'),
            reviewBody: t('pay.reviewBody'),
            viewOrder: t('pay.viewOrder'),
            stillWaiting: t('pay.stillWaiting'),
          }}
        />
        {sandbox ? (
          <Link href={`/dev/sandbox-pay/${payment.id}`} className={buttonClass('secondary', { full: true, small: true })}>
            {t('pay.simulator')}
          </Link>
        ) : null}
        <form action={reorderToCart}>
          <input type="hidden" name="orderId" value={order.id} />
          <button type="submit" className={buttonClass('text', { full: true, small: true })}>{t('order.payAgain')}</button>
        </form>
      </Card>
    </div>
  );
}
