import { describe, expect, it } from 'vitest';
import tips from '../../src/data/tips.json';
import ja from '../../src/i18n/ja.json';
import en from '../../src/i18n/en.json';
import { CHART_RANGES, createEntitlements, DEFAULT_POLICY, type Policy } from '../../src/core/entitlements';
import { allCountries, currencyFlagCountry, CURRENCIES, currenciesOfCountry, guessHomeCurrency, initialCurrencies, searchCountries, searchCurrencies } from '../../src/core/currencies';
import { invert, isShorterThan, pairKey, sliceRange, stats } from '../../src/core/history';

describe('通貨のデータ（R-CONV-00, 00a）', () => {
  it('159 通貨', () => {
    expect(CURRENCIES).toHaveLength(159);
    expect(CURRENCIES.find((c) => c.code === 'XDR')).toBeUndefined();
  });

  it('国から通貨', () => {
    expect(currenciesOfCountry('JP')).toEqual(['JPY']);
    expect(currenciesOfCountry('TH')).toEqual(['THB']);
    expect(currenciesOfCountry('DE')).toEqual(['EUR']);
    expect(currenciesOfCountry('PA')).toEqual(['PAB', 'USD']);
  });

  it('自国の通貨の推定と、初めの一覧', () => {
    expect(guessHomeCurrency(['ja-JP'])).toBe('JPY');
    expect(guessHomeCurrency(['ja'])).toBe('JPY');
    expect(guessHomeCurrency(['de-DE'])).toBe('EUR');
    expect(guessHomeCurrency(['en-US'])).toBe('USD');
    expect(guessHomeCurrency(['xx-invalid-@@'])).toBe('USD');
    expect(initialCurrencies('JPY')).toEqual(['JPY', 'USD']);
    expect(initialCurrencies('USD')).toEqual(['USD', 'EUR']);
  });

  it('国の名前・通貨の名前・コードで検索できる', () => {
    expect(searchCurrencies('タイ', 'ja').map((c) => c.code)).toContain('THB');
    expect(searchCurrencies('France', 'en').map((c) => c.code)).toContain('EUR');
    expect(searchCurrencies('バーツ', 'ja').map((c) => c.code)).toContain('THB');
    expect(searchCurrencies('jpy', 'en').map((c) => c.code)).toEqual(['JPY']);
  });

  it('国の名前（表示の言語と英語）とコードで国を検索できる（T-007）', () => {
    expect(searchCountries('タイ', 'ja')).toContain('TH');
    expect(searchCountries('たい', 'ja')).toContain('TH'); // ひらがなでも
    expect(searchCountries('iceland', 'ja')).toEqual(['IS']); // 日本語の画面でも英語の名前で
    expect(searchCountries('us', 'en')).toContain('US');
    expect(searchCountries('zzzz', 'en')).toEqual([]);
    // 名前が入れた文字で始まる国が先
    const fu = searchCountries('ふ', 'ja');
    expect(fu.indexOf('FR')).toBeLessThan(fu.indexOf('AF'));
  });

  it('通貨の印に使う国旗の国（1 つに決まらない通貨は undefined。T-008）', () => {
    expect(currencyFlagCountry('USD')).toBe('US');
    expect(currencyFlagCountry('JPY')).toBe('JP');
    expect(currencyFlagCountry('CHF')).toBe('CH');
    expect(currencyFlagCountry('EUR')).toBe('EU');
    expect(currencyFlagCountry('XCD')).toBeUndefined(); // 東カリブの複数の国
  });

  it('国の一覧は、その言語の名前の順で、目安の無い国も含む', () => {
    const list = allCountries('en');
    expect(list.length).toBeGreaterThan(200);
    expect(list).toContain('IS');
    expect(list.indexOf('AR')).toBeLessThan(list.indexOf('BR'));
    expect(searchCountries('', 'en')).toEqual(list);
  });
});

describe('チップのデータの形（R-TIP-02）', () => {
  it('出典の URL は https だけ、全部の国に 4 つの場面がある', () => {
    for (const s of Object.values(tips.sources)) expect(s.url).toMatch(/^https:\/\//);
    for (const [code, c] of Object.entries(tips.countries)) {
      expect(code).toMatch(/^[A-Z]{2}$/);
      expect(Object.keys(tips.sources)).toContain(c.src);
      for (const scene of ['restaurant', 'taxi', 'porter', 'housekeeping'] as const) {
        expect(tips.levels).toContain(c[scene].level);
      }
    }
  });
});

describe('文言（R-I18N-02）', () => {
  it('日本語と英語のキーが一致する', () => {
    expect(Object.keys(ja).sort()).toEqual(Object.keys(en).sort());
  });
  it('文言に HTML を含めない', () => {
    for (const v of [...Object.values(ja), ...Object.values(en)]) expect(v).not.toMatch(/<[a-z]/i);
  });
});

describe('機能の利用可否の表（R-PRO-01, AC-20, AC-20a）', () => {
  it('第 1 段階では全部使える。広告は出さない', () => {
    const e = createEntitlements('free');
    expect(e.isEnabled('tab.chart')).toBe(true);
    expect(CHART_RANGES.every((r) => e.chartRangeAllowed(r))).toBe(true);
    expect(e.isEnabled('ads.show')).toBe(false);
    expect(e.tipCountryAllowed('US')).toBe(true);
  });

  it('表を変えるだけで、グラフの期間と通貨の数を Pro 限定にできる', () => {
    const policy: Policy = {
      ...DEFAULT_POLICY,
      'chart.ranges': { kind: 'set', free: ['7d', '1m'], pro: CHART_RANGES },
      'converter.maxCurrencies': { kind: 'limit', free: 3, pro: Infinity },
    };
    const free = createEntitlements('free', policy);
    const pro = createEntitlements('pro', policy);
    expect(free.chartRangeAllowed('1m')).toBe(true);
    expect(free.chartRangeAllowed('3m')).toBe(false);
    expect(pro.chartRangeAllowed('5y')).toBe(true);
    expect(free.limit('converter.maxCurrencies')).toBe(3);
    expect(pro.limit('converter.maxCurrencies')).toBe(Infinity);
  });
});

describe('グラフの履歴（R-CHART）', () => {
  const pts = [
    { date: '2026-11-01', rate: 100 },
    { date: '2026-11-15', rate: 120 },
    { date: '2026-11-27', rate: 150 },
  ];
  it('期間の切り出しと統計', () => {
    expect(sliceRange(pts, '7d', '2026-11-28').map((p) => p.date)).toEqual(['2026-11-27']);
    const s = stats(pts)!;
    expect(s.changePercent).toBeCloseTo(50, 5);
    expect(s.high.rate).toBe(150);
    expect(s.low.rate).toBe(100);
  });
  it('逆向きは逆数で、変化の割合は −33.33%', () => {
    const s = stats(invert(pts))!;
    expect(s.changePercent).toBeCloseTo(-33.333, 2);
    expect(s.high.date).toBe('2026-11-01');
  });
  it('履歴が短い通貨', () => {
    expect(isShorterThan(pts, '5y', '2026-11-28')).toBe(true);
    expect(isShorterThan(pts, '7d', '2026-11-28')).toBe(false);
  });
  it('ペアの向きをそろえる', () => {
    expect(pairKey('USD', 'JPY')).toEqual({ key: 'history:JPY-USD', base: 'JPY', quote: 'USD', inverted: true });
    expect(pairKey('JPY', 'USD').inverted).toBe(false);
  });
});
