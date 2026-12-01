import 'server-only';
import { safeEqualHex, sha256Hex } from '@/lib/payments/signature';

/** Vercel Cron sends "Authorization: Bearer <CRON_SECRET>". */
export function isCronAuthorised(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = request.headers.get('authorization') ?? '';
  return safeEqualHex(sha256Hex(given), sha256Hex(`Bearer ${secret}`));
}
