import { requireRole } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { StatusBadge } from '@/components/StatusBadge';
import { Card, PageTitle, buttonClass } from '@/components/ui';
import { setReviewStatus } from '../actions';

export default async function AdminReviewsPage() {
  const { supabase } = await requireRole('admin', '/admin/reviews');
  const { data: reviews } = await supabase
    .from('reviews')
    .select('id, rating, body, reviewer_name, status, created_at, products(title)')
    .order('created_at', { ascending: false })
    .limit(100);
  return (
    <div className="flex flex-col gap-3">
      <PageTitle sub="Only buyers of an item can review it. Hide reviews that are abusive or off-topic.">Reviews</PageTitle>
      {(reviews ?? []).map((r) => (
        <Card key={r.id} className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <strong className="text-sm">{(r.products as { title?: string } | null)?.title}</strong>
            <StatusBadge status={r.status} />
          </div>
          <p className="text-sm text-slate">{r.reviewer_name} · {r.rating} of 5 · {formatDate(r.created_at)}</p>
          {r.body ? <p>{r.body}</p> : null}
          <form action={setReviewStatus}>
            <input type="hidden" name="reviewId" value={r.id} />
            <input type="hidden" name="status" value={r.status === 'visible' ? 'hidden' : 'visible'} />
            <button className={buttonClass(r.status === 'visible' ? 'danger' : 'secondary', { small: true })}>{r.status === 'visible' ? 'Hide' : 'Show again'}</button>
          </form>
        </Card>
      ))}
    </div>
  );
}
