/** "TZS 12,500". Whole shillings only; never shows decimals. */
export function formatTZS(amount: number | string | bigint | null | undefined): string {
  const n = Math.trunc(Number(amount ?? 0));
  const sign = n < 0 ? '-' : '';
  const digits = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}TZS ${digits}`;
}

/** Date in Tanzania time, e.g. "16 Nov 2026". */
export function formatDate(value: string | Date | null | undefined, locale: 'sw' | 'en' = 'en'): string {
  if (!value) return '';
  const d = typeof value === 'string' ? new Date(value) : value;
  return new Intl.DateTimeFormat(locale === 'sw' ? 'sw-TZ' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Africa/Dar_es_Salaam',
  }).format(d);
}

export function formatDateTime(value: string | Date | null | undefined, locale: 'sw' | 'en' = 'en'): string {
  if (!value) return '';
  const d = typeof value === 'string' ? new Date(value) : value;
  return new Intl.DateTimeFormat(locale === 'sw' ? 'sw-TZ' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Africa/Dar_es_Salaam',
  }).format(d);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
