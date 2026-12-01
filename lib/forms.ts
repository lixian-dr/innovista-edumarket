/** Returned by server actions used with <ActionForm>. */
export type FormState = { error?: string; ok?: string } | null;

export function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === 'string' ? v.trim() : '';
}

export function optStr(fd: FormData, key: string): string | null {
  const v = str(fd, key);
  return v === '' ? null : v;
}

/** Whole-number field; null when empty or not a non-negative integer. */
export function int(fd: FormData, key: string): number | null {
  const v = str(fd, key).replace(/[,\s]/g, '');
  if (!/^\d+$/.test(v)) return null;
  const n = Number(v);
  return Number.isSafeInteger(n) ? n : null;
}

export function isUuid(v: string | null | undefined): v is string {
  return !!v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}

/** Only same-site relative paths, to avoid open redirects after sign-in. */
export function safeNext(next: string | null | undefined, fallback = '/'): string {
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return fallback;
  return next;
}
