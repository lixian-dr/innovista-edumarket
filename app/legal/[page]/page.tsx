import { notFound } from 'next/navigation';
import { getT } from '@/lib/i18n/server';
import { Card, Notice, PageTitle } from '@/components/ui';

// DRAFT policy outlines only. They state how the platform actually works so a lawyer can
// turn them into binding text; they are not legal advice and must be replaced before launch.
const PAGES = {
  terms: {
    key: 'legal.terms',
    body: [
      'Innovista EduMarket is operated by Innovista Prime. Buyers purchase from independent sellers; Innovista Prime collects payment and pays sellers after deducting a commission.',
      'Accounts must use accurate details. You are responsible for activity on your account.',
      'Digital products are licensed for the buyer’s own teaching use. Re-selling or publicly sharing purchased files is not allowed.',
      'Sellers must own or have the right to sell everything they list. Products are reviewed before publication and may be removed.',
      'Prices are in Tanzanian shillings and include any amount shown at checkout. An order is confirmed only when payment is verified.',
    ],
  },
  privacy: {
    key: 'legal.privacy',
    body: [
      'We collect your name, email, phone number, delivery addresses and order history to run your account and deliver your orders.',
      'Sellers see the delivery name, phone and address for orders they must ship. Sellers never see your payment details.',
      'Payment is handled by our mobile money provider. We store the phone number used, the amount and the payment reference.',
      'We keep order and payment records for as long as the law requires. You can ask us to correct or delete other personal data.',
    ],
  },
  refunds: {
    key: 'legal.refunds',
    body: [
      'You can request a refund from the order page. Each request is reviewed by our team.',
      'Digital products: a refund is considered when the file is faulty, missing or not as described. An approved refund removes your access to the file.',
      'Physical products: report a problem after delivery. Returns are arranged with the seller.',
      'Approved refunds are paid back to the mobile money number used for payment.',
      'The refund window and return conditions are open decisions to be set by Innovista Prime.',
    ],
  },
  copyright: {
    key: 'legal.copyright',
    body: [
      'We respect the rights of authors and publishers. Sellers confirm they have the right to sell each product.',
      'Anyone can report a product through the link on its page. We hide the product while the report is reviewed.',
      'If the report is upheld the product stays removed and repeated infringement leads to suspension of the seller.',
      'If the report is rejected the product is restored and both parties are told the outcome.',
    ],
  },
} as const;

export function generateStaticParams() {
  return Object.keys(PAGES).map((page) => ({ page }));
}

export default async function LegalPage({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params;
  const entry = PAGES[page as keyof typeof PAGES];
  if (!entry) notFound();
  const { t } = await getT();
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle>{t(entry.key)}</PageTitle>
      <div className="mb-4"><Notice tone="warning">{t('legal.draft')}</Notice></div>
      <Card>
        <ol className="flex list-decimal flex-col gap-3 pl-5 leading-7">
          {entry.body.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
