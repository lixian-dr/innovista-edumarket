import { requireSeller } from '@/lib/seller';
import { getT } from '@/lib/i18n/server';
import { formatDate, formatTZS } from '@/lib/format';
import { ActionForm, SubmitButton } from '@/components/forms';
import { StatusBadge } from '@/components/StatusBadge';
import { Card, Field, PageTitle, SectionTitle, inputClass } from '@/components/ui';
import { addPayoutAccount, requestPayout } from '../actions';

export default async function EarningsPage() {
  const { t, locale } = await getT();
  const { supabase, seller } = await requireSeller();
  const [balances, ledger, accounts, payouts, minSetting] = await Promise.all([
    supabase.rpc('seller_balances'),
    supabase.from('ledger_entries').select('id, entry_type, amount_tzs, available_at, memo, created_at').eq('seller_id', seller.id).order('created_at', { ascending: false }).limit(100),
    supabase.from('seller_payout_accounts').select('*').eq('seller_id', seller.id).order('created_at'),
    supabase.from('payouts').select('id, amount_tzs, status, provider_reference, created_at').eq('seller_id', seller.id).order('created_at', { ascending: false }).limit(50),
    supabase.from('platform_settings').select('value').eq('key', 'payout_min_tzs').maybeSingle(),
  ]);
  const bal = (Array.isArray(balances.data) ? balances.data[0] : balances.data) ?? { available_tzs: 0, pending_tzs: 0 };
  const minimum = Number(minSetting.data?.value ?? 0);
  const now = Date.now();

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{t('se.title')}</PageTitle>
      <div className="grid grid-cols-2 gap-3">
        <Card><p className="text-sm text-slate">{t('seller.available')}</p><p className="font-heading text-2xl font-bold text-brand">{formatTZS(bal.available_tzs)}</p><p className="text-xs text-slate">{t('se.availableHelp')}</p></Card>
        <Card><p className="text-sm text-slate">{t('seller.pendingBalance')}</p><p className="font-heading text-2xl font-bold text-ink">{formatTZS(bal.pending_tzs)}</p><p className="text-xs text-slate">{t('se.pendingHelp')}</p></Card>
      </div>

      <Card>
        <SectionTitle>{t('se.request')}</SectionTitle>
        {(accounts.data ?? []).length === 0 ? <p className="text-slate">{t('se.noAccounts')}</p> : (
          <ActionForm action={requestPayout} resetOnSuccess>
            <Field label={t('se.amount')} name="amount" help={minimum ? t('se.minimum', { amount: formatTZS(minimum) }) : undefined}>
              <input id="amount" name="amount" required inputMode="numeric" className={inputClass} />
            </Field>
            <Field label={t('se.account')} name="accountId">
              <select id="accountId" name="accountId" className={inputClass}>
                {accounts.data!.map((a) => <option key={a.id} value={a.id}>{a.provider} · {a.account_name} · {a.account_number}</option>)}
              </select>
            </Field>
            <SubmitButton pendingLabel={t('common.working')}>{t('se.request')}</SubmitButton>
          </ActionForm>
        )}
      </Card>

      <Card>
        <SectionTitle>{t('se.accounts')}</SectionTitle>
        <ul className="mb-3 flex flex-col gap-1 text-sm">
          {(accounts.data ?? []).map((a) => <li key={a.id}>{t(`se.${a.method as 'bank'}`)} · {a.provider} · {a.account_name} · {a.account_number}</li>)}
        </ul>
        <details open={(accounts.data ?? []).length === 0}>
          <summary className="flex min-h-11 cursor-pointer items-center font-bold text-brand">{t('se.addAccount')}</summary>
          <ActionForm action={addPayoutAccount} className="mt-2 grid gap-3 md:grid-cols-2" resetOnSuccess>
            <Field label={t('se.method')} name="method">
              <select id="method" name="method" className={inputClass}>
                <option value="mobile_money">{t('se.mobile_money')}</option>
                <option value="bank">{t('se.bank')}</option>
              </select>
            </Field>
            <Field label={t('se.provider')} name="provider"><input id="provider" name="provider" required placeholder="M-Pesa" className={inputClass} /></Field>
            <Field label={t('se.accountName')} name="accountName"><input id="accountName" name="accountName" required className={inputClass} /></Field>
            <Field label={t('se.accountNumber')} name="accountNumber"><input id="accountNumber" name="accountNumber" required className={inputClass} /></Field>
            <div className="md:col-span-2"><SubmitButton pendingLabel={t('common.working')} variant="secondary">{t('se.addAccount')}</SubmitButton></div>
          </ActionForm>
        </details>
      </Card>

      <Card className="p-0">
        <h2 className="px-4 pb-2 pt-4 font-heading text-lg font-semibold">{t('se.payouts')}</h2>
        <ul>
          {(payouts.data ?? []).map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm">
              <span>{formatDate(p.created_at, locale)}{p.provider_reference ? ` · ${p.provider_reference}` : ''}</span>
              <span className="flex items-center gap-2"><strong>{formatTZS(p.amount_tzs)}</strong><StatusBadge status={p.status} label={t(`payout.${p.status as 'paid'}`)} /></span>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="p-0">
        <h2 className="px-4 pb-2 pt-4 font-heading text-lg font-semibold">{t('se.ledger')}</h2>
        {(ledger.data ?? []).length === 0 ? <p className="px-4 pb-4 text-slate">{t('se.noEntries')}</p> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-slate">
                <tr><th scope="col" className="px-4 py-2">{t('common.date')}</th><th scope="col" className="px-2 py-2">{t('common.status')}</th><th scope="col" className="px-4 py-2 text-right">TZS</th></tr>
              </thead>
              <tbody>
                {ledger.data!.map((e) => (
                  <tr key={e.id} className="border-t border-line align-top">
                    <td className="px-4 py-2 whitespace-nowrap">{formatDate(e.created_at, locale)}</td>
                    <td className="px-2 py-2">
                      <strong>{t(`se.entry.${e.entry_type as 'sale'}`)}</strong> {e.memo ? <span className="text-slate">· {e.memo}</span> : null}
                      <br />
                      <span className="text-xs text-slate">
                        {e.available_at == null ? t('se.uncleared') : new Date(e.available_at).getTime() > now ? t('se.clears', { date: formatDate(e.available_at, locale) }) : ''}
                      </span>
                    </td>
                    <td className={`px-4 py-2 text-right font-bold whitespace-nowrap ${Number(e.amount_tzs) < 0 ? 'text-danger' : ''}`}>{Number(e.amount_tzs).toLocaleString('en-US')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
