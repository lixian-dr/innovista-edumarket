/** Known error codes raised by the database functions and policies. */
export const KNOWN_ERRORS = [
  'not_authenticated',
  'invalid_msisdn',
  'invalid_channel',
  'cart_empty',
  'item_unavailable',
  'invalid_quantity',
  'already_owned',
  'variant_required',
  'insufficient_stock',
  'address_required',
  'no_delivery_to_region',
  'commission_not_configured',
  'forbidden',
  'invalid_transition',
  'order_not_paid',
  'refund_exists',
  'invalid_account',
  'below_minimum',
  'insufficient_balance',
  'publish_requires_file',
  'publish_requires_variant',
  'category_division_mismatch',
  'reference_required',
  'invalid_state',
  'duplicate',
] as const;

export type ErrorCode = (typeof KNOWN_ERRORS)[number] | 'generic';

/** Maps a Postgres/PostgREST error message to a code the UI can translate. */
export function errorCode(message: string | null | undefined): ErrorCode {
  const m = (message ?? '').toLowerCase();
  for (const code of KNOWN_ERRORS) {
    if (m.includes(code)) return code;
  }
  if (m.includes('row-level security') || m.includes('permission denied')) return 'forbidden';
  if (m.includes('duplicate key')) return 'duplicate';
  return 'generic';
}
