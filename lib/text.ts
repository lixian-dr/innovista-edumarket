/** URL slug from any title, keeping only a-z and 0-9. */
export function slugify(input: string, maxLength = 60): string {
  const base = input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
  return base || 'item';
}

/** Slug with a short random suffix so two sellers can use the same title. */
export function uniqueSlug(input: string, random: () => string = () => Math.random().toString(36).slice(2, 8)): string {
  return `${slugify(input, 50)}-${random().replace(/[^a-z0-9]/g, '').slice(0, 6) || 'x'}`;
}

/**
 * Turns free text into a Postgres prefix tsquery ("form two bio" -> "form:* & two:* & bio:*")
 * so partial words match. Strips every operator character, so user input cannot inject syntax.
 */
export function toPrefixQuery(input: string): string | null {
  const tokens = (input ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 0)
    .slice(0, 8);
  if (tokens.length === 0) return null;
  return tokens.map((t) => `${t}:*`).join(' & ');
}

/** Safe storage file name: keeps the extension, drops anything unusual. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? '';
  const dot = base.lastIndexOf('.');
  const rawExt = dot > 0 ? base.slice(dot + 1) : '';
  const ext = /^[a-z0-9]{1,8}$/i.test(rawExt) ? rawExt.toLowerCase() : '';
  const stem = slugify(ext ? base.slice(0, dot) : base, 60);
  return ext ? `${stem}.${ext}` : stem;
}
