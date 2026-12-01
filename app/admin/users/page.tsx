import { requireRole } from '@/lib/auth';
import { formatDate } from '@/lib/format';
import { ActionForm, SubmitButton } from '@/components/forms';
import { Badge, Card, PageTitle, buttonClass, inputClass } from '@/components/ui';
import { setRole } from '../actions';

export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const { supabase, user } = await requireRole('admin', '/admin/users');
  let query = supabase.from('profiles').select('id, email, full_name, created_at, user_roles!user_roles_user_id_fkey(role)').order('created_at', { ascending: false }).limit(50);
  const term = (q ?? '').replace(/[%,()*]/g, '').trim().slice(0, 80);
  if (term) query = query.or(`email.ilike.%${term}%,full_name.ilike.%${term}%`);
  const { data: users } = await query;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="Seller roles are granted by approving a seller application. Only admin access is managed here.">Users</PageTitle>
      <form className="flex gap-2">
        <label htmlFor="q" className="sr-only">Search by name or email</label>
        <input id="q" name="q" defaultValue={term} placeholder="Search by name or email" className={inputClass} />
        <button className={buttonClass('primary', { small: true })}>Search</button>
      </form>
      <Card className="p-0">
        <ul>
          {(users ?? []).map((u) => {
            const roles = (u.user_roles ?? []).map((r: { role: string }) => r.role);
            const isAdmin = roles.includes('admin');
            return (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-0">
                <span className="text-sm">
                  <strong>{u.full_name || '—'}</strong> · {u.email}<br />
                  <span className="text-slate">Joined {formatDate(u.created_at)}</span>{' '}
                  {roles.map((r: string) => <Badge key={r} tone={r === 'admin' ? 'danger' : r === 'seller' ? 'brand' : 'neutral'}>{r}</Badge>)}
                </span>
                {u.id !== user.id ? (
                  <ActionForm action={setRole} className="flex flex-col">
                    <input type="hidden" name="userId" value={u.id} />
                    <input type="hidden" name="grant" value={isAdmin ? 'false' : 'true'} />
                    <SubmitButton pendingLabel="Working…" variant={isAdmin ? 'danger' : 'secondary'} small>{isAdmin ? 'Remove admin' : 'Make admin'}</SubmitButton>
                  </ActionForm>
                ) : null}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
