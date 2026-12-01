import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normaliseTzMsisdn, displayMsisdn, maskMsisdn } from '../../lib/phone';
import { slugify, uniqueSlug, toPrefixQuery, safeFileName } from '../../lib/text';
import { formatTZS } from '../../lib/format';
import { int, isUuid, safeNext } from '../../lib/forms';
import { isPathInFolder } from '../../lib/storage';
import { errorCode } from '../../lib/errors';
import { interpolate, translator } from '../../lib/i18n/core';
import { en } from '../../messages/en';
import { sw } from '../../messages/sw';
import { TZ_REGIONS } from '../../lib/regions';

test('Tanzanian mobile numbers are normalised to 255XXXXXXXXX', () => {
  for (const input of ['0712 345 678', '712345678', '+255 712 345 678', '255712345678', '0712-345-678', '0652000000']) {
    assert.match(normaliseTzMsisdn(input) ?? '', /^255[67]\d{8}$/, input);
  }
  assert.equal(normaliseTzMsisdn('0712 345 678'), '255712345678');
  for (const bad of ['', '12345', '0222123456', '+254712345678', '07123456789', 'abc']) {
    assert.equal(normaliseTzMsisdn(bad), null, bad);
  }
  assert.equal(displayMsisdn('255712345678'), '+255 712 345 678');
  assert.equal(maskMsisdn('255712345678'), '+255 712 *** 678');
});

test('slugs are URL safe and unique slugs differ', () => {
  assert.equal(slugify('Form Two Biology — Scheme of Work (2026)!'), 'form-two-biology-scheme-of-work-2026');
  assert.equal(slugify('Ñame çafé'), 'name-cafe');
  assert.equal(slugify('!!!'), 'item');
  assert.match(uniqueSlug('Notes', () => 'ab12cd'), /^notes-ab12cd$/);
});

test('search input becomes a prefix query with no operator injection', () => {
  assert.equal(toPrefixQuery('form two bio'), 'form:* & two:* & bio:*');
  assert.equal(toPrefixQuery("bio') | !x & <-> :*"), 'bio:* & x:*');
  assert.equal(toPrefixQuery('   '), null);
  assert.equal(toPrefixQuery('a b c d e f g h i j')?.split('&').length, 8);
});

test('file names are made safe and keep their extension', () => {
  assert.equal(safeFileName('Scheme of Work FINAL.PDF'), 'scheme-of-work-final.pdf');
  assert.equal(safeFileName('../../etc/passwd'), 'passwd');
  assert.equal(safeFileName('C:\\Users\\me\\Exam 1.docx'), 'exam-1.docx');
  assert.equal(safeFileName('notes'), 'notes');
});

test('TZS formatting', () => {
  assert.equal(formatTZS(95200), 'TZS 95,200');
  assert.equal(formatTZS('1000000'), 'TZS 1,000,000');
  assert.equal(formatTZS(-500), '-TZS 500');
  assert.equal(formatTZS(null), 'TZS 0');
});

test('form helpers', () => {
  const fd = new FormData();
  fd.set('a', ' 12,500 ');
  fd.set('b', '-3');
  fd.set('c', '1.5');
  assert.equal(int(fd, 'a'), 12500);
  assert.equal(int(fd, 'b'), null);
  assert.equal(int(fd, 'c'), null);
  assert.equal(isUuid('00000000-0000-0000-0000-0000000000a1'), true);
  assert.equal(isUuid("x' or 1=1"), false);
});

test('redirect targets cannot leave the site', () => {
  assert.equal(safeNext('/account/orders'), '/account/orders');
  assert.equal(safeNext('//evil.example'), '/');
  assert.equal(safeNext('https://evil.example'), '/');
  assert.equal(safeNext('/\\evil.example'), '/');
  assert.equal(safeNext(null, '/x'), '/x');
});

test('upload paths must sit directly inside the expected folder', () => {
  const folder = 'seller-1/product-1';
  assert.equal(isPathInFolder('seller-1/product-1/abc-file.pdf', folder), true);
  assert.equal(isPathInFolder('seller-2/product-1/abc.pdf', folder), false);
  assert.equal(isPathInFolder('seller-1/product-1/../product-2/a.pdf', folder), false);
  assert.equal(isPathInFolder('seller-1/product-1/sub/a.pdf', folder), false);
  assert.equal(isPathInFolder('seller-1/product-1/', folder), false);
  assert.equal(isPathInFolder('/seller-1/product-1/a.pdf', folder), false);
});

test('database errors map to translatable codes', () => {
  assert.equal(errorCode('insufficient_stock'), 'insufficient_stock');
  assert.equal(errorCode('new row violates row-level security policy for table "products"'), 'forbidden');
  assert.equal(errorCode('permission denied for table orders'), 'forbidden');
  assert.equal(errorCode('duplicate key value violates unique constraint'), 'duplicate');
  assert.equal(errorCode('something unexpected'), 'generic');
  for (const code of ['insufficient_stock', 'forbidden', 'duplicate', 'generic', 'commission_not_configured']) {
    assert.ok(`error.${code}` in en, `missing translation for error.${code}`);
  }
});

test('translations: same keys in both languages, placeholders preserved', () => {
  assert.deepEqual(Object.keys(sw).sort(), Object.keys(en).sort());
  for (const key of Object.keys(en) as (keyof typeof en)[]) {
    const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
    assert.equal(vars(sw[key]), vars(en[key]), `placeholders differ for ${key}`);
    assert.ok(sw[key].trim().length > 0, `empty Kiswahili string for ${key}`);
  }
  assert.equal(interpolate('Hi {name}, {missing}', { name: 'Asha' }), 'Hi Asha, {missing}');
  assert.equal(translator('sw')('cart.title'), 'Kikapu');
  assert.equal(translator('en')('pay.order', { n: 100001 }), 'Order #100001');
});

test('31 Tanzanian regions', () => {
  assert.equal(TZ_REGIONS.length, 31);
  assert.equal(new Set(TZ_REGIONS).size, 31);
});
