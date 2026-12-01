import { requireSeller } from '@/lib/seller';
import { getT } from '@/lib/i18n/server';
import { formatDate } from '@/lib/format';
import { ActionForm, SubmitButton } from '@/components/forms';
import { Card, Empty, PageTitle, inputClass } from '@/components/ui';
import { replyToReview } from '../actions';

export default async function SellerReviewsPage() {
  const { t, locale } = await getT();
  const { supabase, seller } = await requireSeller();
  const { data: reviews } = await supabase
    .from('reviews')
    .select('id, rating, body, reviewer_name, seller_reply, created_at, products!inner(title, seller_id)')
    .eq('products.seller_id', seller.id)
    .order('created_at', { ascending: false })
    .limit(100);
  type R = { id: string; rating: number; body: string; reviewer_name: string; seller_reply: string | null; created_at: string; products: { title: string } };

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t('sr.title')}</PageTitle>
      {(reviews ?? []).length === 0 ? <Empty title={t('sr.empty')} /> : null}
      {((reviews ?? []) as unknown as R[]).map((r) => (
        <Card key={r.id} className="flex flex-col gap-2">
          <p className="text-sm text-slate">{r.products.title}</p>
          <p className="flex justify-between text-sm"><strong>{r.reviewer_name}</strong><span>{t('product.ratingOutOf', { n: r.rating })} · {formatDate(r.created_at, locale)}</span></p>
          {r.body ? <p>{r.body}</p> : null}
          <ActionForm action={replyToReview} className="flex flex-col gap-2">
            <input type="hidden" name="reviewId" value={r.id} />
            <label className="text-sm font-bold" htmlFor={`reply-${r.id}`}>{t('sr.reply')}</label>
            <textarea id={`reply-${r.id}`} name="reply" rows={2} maxLength={1000} defaultValue={r.seller_reply ?? ''} className={`${inputClass} py-3`} />
            <SubmitButton pendingLabel={t('common.working')} variant="secondary" small>{t('sr.reply')}</SubmitButton>
          </ActionForm>
        </Card>
      ))}
    </div>
  );
}
