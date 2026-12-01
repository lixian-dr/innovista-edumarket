/**
 * Normalises a Tanzanian mobile number to international form without "+",
 * e.g. "0712 345 678", "712345678", "+255 712 345 678" -> "255712345678".
 * Returns null when the input is not a Tanzanian mobile number (prefix 6 or 7).
 */
export function normaliseTzMsisdn(input: string): string | null {
  const digits = (input ?? '').replace(/[\s\-().]/g, '').replace(/^\+/, '');
  let national: string;
  if (/^255\d{9}$/.test(digits)) national = digits.slice(3);
  else if (/^0\d{9}$/.test(digits)) national = digits.slice(1);
  else if (/^\d{9}$/.test(digits)) national = digits;
  else return null;
  if (!/^[67]\d{8}$/.test(national)) return null;
  return `255${national}`;
}

/** "255712345678" -> "+255 712 345 678" */
export function displayMsisdn(msisdn: string | null | undefined): string {
  if (!msisdn || !/^255\d{9}$/.test(msisdn)) return msisdn ?? '';
  return `+255 ${msisdn.slice(3, 6)} ${msisdn.slice(6, 9)} ${msisdn.slice(9)}`;
}

/** Mask for logs and admin lists: "+255 712 *** 678" */
export function maskMsisdn(msisdn: string | null | undefined): string {
  if (!msisdn || !/^255\d{9}$/.test(msisdn)) return '';
  return `+255 ${msisdn.slice(3, 6)} *** ${msisdn.slice(9)}`;
}
