// Checks that every translation key used in the code exists, and that en and sw match.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { en } from '../messages/en';
import { sw } from '../messages/sw';

const keys = new Set(Object.keys(en));
const missingSw = [...keys].filter((k) => !(k in sw));
const extraSw = Object.keys(sw).filter((k) => !keys.has(k));

function walk(dir: string, out: string[] = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (['node_modules', '.next', 'messages', 'scripts', 'tests', 'supabase'].includes(f)) continue;
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(f)) out.push(p);
  }
  return out;
}

const unknown: string[] = [];
const dynamicPrefixes = new Set<string>();
for (const file of walk('.')) {
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) if (!keys.has(m[1])) unknown.push(`${file}: ${m[1]}`);
  for (const m of src.matchAll(/\bt\(\s*`([a-zA-Z0-9_.]*)\$\{/g)) dynamicPrefixes.add(m[1]);
}
for (const prefix of dynamicPrefixes) {
  if (![...keys].some((k) => k.startsWith(prefix))) unknown.push(`dynamic prefix with no keys: ${prefix}`);
}

if (missingSw.length || extraSw.length || unknown.length) {
  console.error({ missingSw, extraSw, unknown });
  process.exit(1);
}
console.log(`i18n ok: ${keys.size} keys in both languages; all static keys used in code exist.`);
