// 作るときに使うデータを生成する台本。
// 入力: scripts/sources/ にある 2 つの取得元の通貨の一覧（2026-11-28 に取得）と、cldr-core の地域ごとの通貨。
// 出力: src/data/currencies.json（加えられる通貨）と src/data/countryCurrency.json（国 → 通貨）。
// 取得元の一覧を取り直すときは scripts/sources/ のファイルを置き換えてから、npm run gen:data を実行する。
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));

const oxr = new Set(Object.keys(read('./sources/oxr-currencies.json')));
const frankfurter = read('./sources/frankfurter-currencies.json');

// 実際の紙幣・硬貨ではない単位は除く（XDR = 国際通貨基金の計算用の単位）
const EXCLUDED = new Set(['XDR']);

const currencies = frankfurter
  .filter((c) => c.type === 'currency' && oxr.has(c.iso_code) && !EXCLUDED.has(c.iso_code))
  .map((c) => ({ code: c.iso_code, historyFrom: c.start_date }))
  .sort((a, b) => a.code.localeCompare(b.code));

const supported = new Set(currencies.map((c) => c.code));

const region = require('cldr-core/supplemental/currencyData.json').supplemental.currencyData.region;
const countryCurrency = {};
for (const [country, entries] of Object.entries(region)) {
  if (!/^[A-Z]{2}$/.test(country)) continue; // 「001」などの地域のまとまりは除く
  const active = entries
    .map((e) => Object.entries(e)[0])
    .filter(([code, info]) => !info._to && info._tender !== 'false' && supported.has(code))
    .map(([code]) => code);
  if (active.length > 0) countryCurrency[country] = active;
}

mkdirSync(new URL('../src/data/', import.meta.url), { recursive: true });
writeFileSync(new URL('../src/data/currencies.json', import.meta.url), JSON.stringify(currencies, null, 1) + '\n');
writeFileSync(new URL('../src/data/countryCurrency.json', import.meta.url), JSON.stringify(countryCurrency) + '\n');
console.log(`currencies: ${currencies.length}, countries: ${Object.keys(countryCurrency).length}`);
