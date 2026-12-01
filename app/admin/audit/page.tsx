import { requireRole } from '@/lib/auth';
import { formatDateTime } from '@/lib/format';
import { Card, PageTitle } from '@/components/ui';

export default async function AuditPage() {
  const { supabase } = await requireRole('admin', '/admin/audit');
  const { data: logs } = await supabase.from('audit_logs').select('id, actor_id, action, entity_type, entity_id, details, created_at').order('created_at', { ascending: false }).limit(200);
  const actorIds = [...new Set((logs ?? []).map((l) => l.actor_id).filter(Boolean))];
  const { data: actors } = actorIds.length ? await supabase.from('profiles').select('id, email').in('id', actorIds) : { data: [] };
  const who = (id: string | null) => (id ? actors?.find((a) => a.id === id)?.email ?? id.slice(0, 8) : 'system');
  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="Append-only record of admin decisions and money events. Latest 200.">Audit log</PageTitle>
      <Card className="overflow-x-auto p-0">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="text-left text-xs text-slate">
            <tr><th scope="col" className="px-4 py-2">When</th><th scope="col" className="px-2 py-2">Who</th><th scope="col" className="px-2 py-2">Action</th><th scope="col" className="px-4 py-2">Details</th></tr>
          </thead>
          <tbody>
            {(logs ?? []).map((l) => (
              <tr key={l.id} className="border-t border-line align-top">
                <td className="px-4 py-2 whitespace-nowrap">{formatDateTime(l.created_at)}</td>
                <td className="px-2 py-2">{who(l.actor_id)}</td>
                <td className="px-2 py-2 font-bold">{l.action}<div className="text-xs font-normal text-slate">{l.entity_type} {l.entity_id?.slice(0, 8)}</div></td>
                <td className="px-4 py-2 font-mono text-xs">{JSON.stringify(l.details)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
