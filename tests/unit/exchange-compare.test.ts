// 両替所の手数料の比べ方（T-017）と、前の形の記録の読み込み（T-014、T-017）
import { describe, expect, it } from 'vitest';
import { cardQuote, groupByShop, impliedRate, quoteFor } from '../../src/core/exchangeCompare';
import { validateFee, type Shop } from '../../src/state/settings';

const table = { USD: 1, JPY: 150, EUR: 0.9, VND: 25400 };
const now = Date.parse('2026-12-10T00:00:00Z');
const parse = (s: string): number | undefined => (s.trim() === '' ? undefined : Number(s.replace(/,/g, '')));
const rate = (id: string, from: string, to: string, value: string, form: 'perFrom' | 'perTo' | 'received' = 'perFrom', paid?: string) => ({
  id,
  from,
  to,
  form,
  value,
  savedAt: now,
  ...(paid !== undefined ? { paid } : {}),
});

describe('店頭の値から 1 両替元あたりの値を出す', () => {
  it('形ごとに読み替える', () => {
    expect(impliedRate('perFrom', 158.9)).toBe(158.9);
    expect(impliedRate('perTo', 0.0063)).toBeCloseTo(158.73, 2);
    expect(impliedRate('per100From', 11)).toBeCloseTo(0.11, 5);
    expect(impliedRate('per100To', 0.63)).toBeCloseTo(158.73, 2);
  });

  it('「受け取った金額」は支払った額で割る。支払った額が無ければ出さない', () => {
    expect(impliedRate('received', 47670, 300)).toBeCloseTo(158.9, 5);
    expect(impliedRate('received', 47670)).toBeUndefined();
    expect(impliedRate('received', 47670, 0)).toBeUndefined();
  });

  it('0 や負の値は出さない', () => {
    expect(impliedRate('perFrom', 0)).toBeUndefined();
    expect(impliedRate('perTo', -1)).toBeUndefined();
  });
});

describe('手数料の計算', () => {
  it('市場レートで替えた場合との差を、両替先の通貨で出す', () => {
    // 市場 1 USD = 160.81 JPY、店頭 158.90。50,000 円を受け取る
    const q = quoteFor(158.9, 160.81, 50000)!;
    expect(q.pay).toBeCloseTo(314.66, 2);
    expect(q.marketPay).toBeCloseTo(310.93, 2);
    expect(q.fee).toBeCloseTo(601, 0);
    expect(q.feePercent).toBeCloseTo(1.2, 1);
  });

  it('市場レートより有利なら、手数料はマイナス', () => {
    const q = quoteFor(174.4, 173.95, 50000)!;
    expect(q.feePercent).toBeLessThan(0);
    expect(q.fee).toBeCloseTo(-129, 0);
  });

  it('受け取りたい額が無ければ、% だけ出す', () => {
    const q = quoteFor(158.9, 160.81, undefined)!;
    expect(q.feePercent).toBeCloseTo(1.2, 1);
    expect(q.pay).toBeUndefined();
    expect(q.fee).toBeUndefined();
  });

  it('カード支払いは、受け取りたい額 × 手数料率', () => {
    expect(cardQuote(1.6, 50000)).toEqual({ feePercent: 1.6, fee: 800 });
    expect(cardQuote(1.6, undefined)).toEqual({ feePercent: 1.6 });
  });
});

describe('両替所ごとに比べる', () => {
  const shops: Shop[] = [
    { id: 'a', letter: 'A', name: '空港', rates: [rate('a1', 'USD', 'JPY', '140'), rate('a2', 'EUR', 'JPY', '160'), rate('a3', 'JPY', 'USD', '155', 'perTo')] },
    { id: 'b', letter: 'B', name: '', rates: [rate('b1', 'USD', 'JPY', '148')] },
  ];
  const input = { to: 'JPY', want: 30000, table, now, parse };

  it('両替先が同じレートだけを、両替所ごとにまとめ、手数料の小さい順に並べる', () => {
    const groups = groupByShop(shops, input);
    expect(groups.map((g) => g.shop.id)).toEqual(['b', 'a']);
    // A: EUR 160（市場 166.67、手数料 4.2%）、USD 140（市場 150、7.1%）。JPY→USD（a3）は出さない
    expect(groups[1]!.rows.map((r) => r.rate.id)).toEqual(['a2', 'a1']);
  });

  it('両替元が違っても、受け取りたい額に対する手数料（両替先の通貨）で比べる', () => {
    const a2 = groupByShop(shops, input)[1]!.rows[0]!;
    expect(a2.quote!.pay).toBeCloseTo(187.5, 2); // 30,000 ÷ 160 EUR
    expect(a2.quote!.fee).toBeCloseTo(1250, 0); // 30,000 × (166.67 / 160 − 1)
  });

  it('「受け取った金額」の形は、支払った額で比べる', () => {
    const s: Shop[] = [{ id: 'c', letter: 'C', name: '', rates: [rate('c1', 'USD', 'JPY', '29400', 'received', '200')] }];
    const row = groupByShop(s, input)[0]!.rows[0]!;
    expect(row.implied).toBeCloseTo(147, 5);
    expect(row.quote!.feePercent).toBeCloseTo(2.04, 2);
  });

  it('受け取りたい額が無くても、手数料率で並べる', () => {
    const groups = groupByShop(shops, { ...input, want: undefined });
    expect(groups.map((g) => g.shop.id)).toEqual(['b', 'a']);
    expect(groups.every((g) => g.rows.every((r) => r.quote && r.quote.fee === undefined))).toBe(true);
  });

  it('7 日を過ぎたレートは除く', () => {
    const old: Shop[] = [{ id: 'd', letter: 'D', name: '', rates: [{ ...rate('d1', 'USD', 'JPY', '150'), savedAt: now - 8 * 86400e3 }] }];
    expect(groupByShop(old, input)).toEqual([]);
  });
});

describe('前の形の記録を読み込む', () => {
  it('T-014 より前の形（1 件 = 1 つの組）を、組が 1 つの両替所に直し、同じ画面で重なった記号は付け直す', () => {
    const raw = {
      from: 'JPY',
      to: 'USD',
      base: 'give',
      give: '10000',
      receive: '',
      shops: [
        { id: 's1', letter: 'A', name: '空港', form: 'perFrom', value: '150', from: 'USD', to: 'JPY', savedAt: now },
        { id: 's2', letter: 'A', name: '', form: 'perFrom', value: '160', from: 'EUR', to: 'JPY', savedAt: now },
      ],
    };
    const state = validateFee(raw)!;
    expect(state.shops).toHaveLength(2);
    expect(state.shops[0]).toMatchObject({ id: 's1', letter: 'A', name: '空港', rates: [{ from: 'USD', to: 'JPY', form: 'perFrom', value: '150' }] });
    expect(state.shops[1]!.letter).toBe('B');
  });

  it('両替先が違う（同じ画面に並ばない）両替所は、記号が重なってもそのまま', () => {
    const shops: Shop[] = [
      { id: 'a', letter: 'A', name: '', rates: [rate('a1', 'JPY', 'USD', '155', 'perTo')] },
      { id: 'b', letter: 'A', name: '', rates: [rate('b1', 'USD', 'JPY', '150')] },
    ];
    const state = validateFee({ to: 'JPY', want: '', holdings: [], shops })!;
    expect(state.shops.map((x) => x.letter)).toEqual(['A', 'A']);
  });

  it('T-017 より前の形（from・give）は、from を持っている通貨にし、受け取りたい額は空にする', () => {
    const shops: Shop[] = [{ id: 'a', letter: 'A', name: '', rates: [rate('a1', 'EUR', 'VND', '27000'), rate('a2', 'VND', 'JPY', '0.006')] }];
    const state = validateFee({ from: 'JPY', to: 'VND', base: 'give', give: '10000', receive: '', shops })!;
    expect(state).toMatchObject({ to: 'VND', want: '', holdings: ['JPY', 'EUR'] });
    expect(state.shops[0]!.rates).toHaveLength(2);
  });

  it('新しい形はそのまま読み、支払った額も残す', () => {
    const shops: Shop[] = [{ id: 'a', letter: 'A', name: '', rates: [rate('a1', 'USD', 'JPY', '29400', 'received', '200')] }];
    const state = validateFee({ to: 'JPY', want: '30,000', holdings: ['USD', 'JPY', 'XXX'], shops })!;
    expect(state).toMatchObject({ to: 'JPY', want: '30,000', holdings: ['USD'] });
    expect(state.shops[0]!.rates[0]!.paid).toBe('200');
  });
});
