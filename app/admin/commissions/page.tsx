import { requireRole } from '@/lib/auth';
import { ActionForm, SubmitButton } from '@/components/forms';
import { Card, Field, Notice, PageTitle, SectionTitle, inputClass } from '@/components/ui';
import { deleteCommission, setCommission, setSetting } from '../actions';

const SETTINGS = [
  { key: 'order_expiry_minutes', label: 'Minutes a buyer has to approve payment before the order expires', fallback: 15 },
  { key: 'digital_hold_days', label: 'Days before digital earnings become available (refund window)', fallback: 7 },
  { key: 'physical_hold_days', label: 'Days after delivery before physical earnings become available', fallback: 3 },
  { key: 'payout_min_tzs', label: 'Minimum payout (TZS)', fallback: 10000 },
];

export default async function CommissionsPage() {
  const { supabase } = await requireRole('admin', '/admin/commissions');
  const [{ data: rules }, { data: settings }, { data: categories }, { data: sellers }] = await Promise.all([
    supabase.from('commission_rules').select('*').order('scope'),
    supabase.from('platform_settings').select('key, value'),
    supabase.from('categories').select('id, name_en, division').order('division'),
    supabase.from('seller_profiles').select('id, display_name').eq('status', 'approved').order('display_name'),
  ]);
  const nameOf = (r: { scope: string; scope_key: string }) =>
    r.scope === 'global' ? 'All sales' : r.scope === 'division' ? r.scope_key : r.scope === 'category'
      ? categories?.find((c) => c.id === r.scope_key)?.name_en ?? r.scope_key
      : sellers?.find((s) => s.id === r.scope_key)?.display_name ?? r.scope_key;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle sub="The most specific rule wins: seller, then category, then division, then all sales. The rate is fixed on each order line at checkout.">Commission and settings</PageTitle>
      {(rules ?? []).length === 0 ? <Notice tone="danger">No commission is set, so checkout is closed. Add an “All sales” rate to open it.</Notice> : null}
      <Card className="p-0">
        <ul>
          {(rules ?? []).map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-0">
              <span><strong>{nameOf(r)}</strong> <span className="text-sm text-slate">({r.scope})</span></span>
              <span className="flex items-center gap-3">
                <strong>{r.rate_bps / 100}%</strong>
                <form action={deleteCommission}><input type="hidden" name="ruleId" value={r.id} /><button className="min-h-11 px-2 text-sm font-bold text-danger">Remove</button></form>
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <SectionTitle>Set a rate</SectionTitle>
        <ActionForm action={setCommission} className="grid gap-3 md:grid-cols-3">
          <Field label="Applies to" name="scope">
            <select id="scope" name="scope" className={inputClass}>
              <option value="global">All sales</option>
              <option value="division">A division</option>
              <option value="category">A category</option>
              <option value="seller">A seller</option>
            </select>
          </Field>
          <Field label="Which one (ignored for all sales)" name="scopeKey">
            <select id="scopeKey" name="scopeKey" className={inputClass}>
              <option value="*">—</option>
              <optgroup label="Divisions">
                <option value="digital">Digital</option><option value="physical_teaching">Teaching materials</option><option value="stationery">Stationery</option>
              </optgroup>
              <optgroup label="Categories">{(categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.name_en}</option>)}</optgroup>
              <optgroup label="Sellers">{(sellers ?? []).map((s) => <option key={s.id} value={s.id}>{s.display_name}</option>)}</optgroup>
            </select>
          </Field>
          <Field label="Rate (%)" name="percent"><input id="percent" name="percent" required inputMode="decimal" className={inputClass} /></Field>
          <div className="md:col-span-3"><SubmitButton pendingLabel="Working…">Save rate</SubmitButton></div>
        </ActionForm>
      </Card>
      <Card className="flex flex-col gap-4">
        <SectionTitle>Settings</SectionTitle>
        <p className="text-sm text-slate">These defaults are placeholders until Innovista Prime confirms its policies.</p>
        {SETTINGS.map((s) => (
          <ActionForm key={s.key} action={setSetting} className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="key" value={s.key} />
            <div className="min-w-60 flex-1">
              <Field label={s.label} name={s.key}>
                <input id={s.key} name="value" inputMode="numeric" defaultValue={String(settings?.find((x) => x.key === s.key)?.value ?? s.fallback)} className={inputClass} />
              </Field>
            </div>
            <SubmitButton pendingLabel="Working…" variant="secondary" small>Save</SubmitButton>
          </ActionForm>
        ))}
      </Card>
    </div>
  );
}
