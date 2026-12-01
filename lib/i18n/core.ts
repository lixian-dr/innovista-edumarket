import { en, type MessageKey } from '@/messages/en';
import { sw } from '@/messages/sw';

export type Locale = 'sw' | 'en';
export const LOCALES: Locale[] = ['sw', 'en'];
export const DEFAULT_LOCALE: Locale = 'sw';
export const LOCALE_COOKIE = 'locale';

const dictionaries: Record<Locale, Record<MessageKey, string>> = { en, sw };

export function isLocale(value: unknown): value is Locale {
  return value === 'sw' || value === 'en';
}

/** Replaces {name} placeholders. Unknown placeholders are left as they are. */
export function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key) => (key in vars ? String(vars[key]) : match));
}

export type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

export function translator(locale: Locale): Translate {
  const dict = dictionaries[locale] ?? dictionaries[DEFAULT_LOCALE];
  return (key, vars) => interpolate(dict[key] ?? en[key] ?? key, vars);
}

/** Picks the localised name column of reference data (categories, levels, subjects). */
export function localName(row: { name_en: string; name_sw: string } | null | undefined, locale: Locale): string {
  if (!row) return '';
  return locale === 'sw' ? row.name_sw : row.name_en;
}

export type { MessageKey };
