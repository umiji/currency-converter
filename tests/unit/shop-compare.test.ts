// 両替所ごとのレートの比べ方と、前の形の記録の読み込み（T-014）
import { describe, expect, it } from 'vitest';
import { groupByShop } from '../../src/core/shopCompare';
import { validateFee, type Shop } from '../../src/state/settings';

const table = { USD: 1, JPY: 150, VND: 25400 };
const now = Date.parse('2026-12-04T00:00:00Z');
const parse = (s: string): number | undefined => (s.trim() === '' ? undefined : Number(s.replace(/,/g, '')));
const rate = (id: string, from: string, to: string, value: string, form: 'perFrom' | 'received' = 'perFrom') => ({ id, from, to, form, value, savedAt: now });

const shops: Shop[] = [
  { id: 'a', letter: 'A', name: '空港', rates: [rate('a1', 'JPY', 'VND', '160'), rate('a2', 'USD', 'VND', '25000'), rate('a3', 'VND', 'JPY', '0.006')] },
  { id: 'b', letter: 'B', name: '', rates: [rate('b1', 'USD', 'VND', '25200')] },
];

describe('両替所ごとに比べる', () => {
  const input = { from: 'JPY', to: 'VND', give: 10000, table, now, parse };

  it('受け取る通貨が同じレートだけを、両替所ごとにまとめ、多く受け取れる順に並べる', () => {
    const groups = groupByShop(shops, input);
    expect(groups.map((g) => g.shop.id)).toEqual(['b', 'a']);
    expect(groups[1]!.rows.map((r) => r.rate.id)).toEqual(['a2', 'a1']); // VND→JPY（a3）は出さない
  });

  it('出す通貨が違うレートは、両替する金額と同じ価値を出したとして計算する', () => {
    const a2 = groupByShop(shops, input)[1]!.rows[0]!;
    expect(a2.amountIn).toBeCloseTo(66.6667, 3); // 10,000 円 ÷ 150
    expect(a2.result!.received).toBeCloseTo(1666666.7, 0);
    expect(a2.result!.lossPercent).toBeCloseTo(1.575, 2); // 25,000 / 25,400
  });

  it('「受け取った金額」の形は、出す通貨が同じときだけ比べる', () => {
    const s: Shop[] = [{ id: 'c', letter: 'C', name: '', rates: [rate('c1', 'USD', 'VND', '1600000', 'received')] }];
    const row = groupByShop(s, input)[0]!.rows[0]!;
    expect(row.result).toBeUndefined();
  });

  it('金額が無いと計算しないが、行は出す', () => {
    const groups = groupByShop(shops, { ...input, give: undefined });
    expect(groups).toHaveLength(2);
    expect(groups.every((g) => g.rows.every((r) => r.result === undefined))).toBe(true);
  });

  it('7 日を過ぎたレートは除く', () => {
    const old: Shop[] = [{ id: 'd', letter: 'D', name: '', rates: [{ ...rate('d1', 'JPY', 'VND', '160'), savedAt: now - 8 * 86400e3 }] }];
    expect(groupByShop(old, input)).toEqual([]);
  });
});

describe('前の形の記録を読み込む', () => {
  it('1 件 = 1 つの組の記録を、組が 1 つの両替所に直し、重なった記号は付け直す', () => {
    const raw = {
      from: 'JPY',
      to: 'USD',
      base: 'give',
      give: '10000',
      receive: '',
      shops: [
        { id: 's1', letter: 'A', name: '空港', form: 'perFrom', value: '150', from: 'USD', to: 'JPY', savedAt: now },
        { id: 's2', letter: 'A', name: '', form: 'perTo', value: '155', from: 'JPY', to: 'USD', savedAt: now },
      ],
    };
    const state = validateFee(raw)!;
    expect(state.shops).toHaveLength(2);
    expect(state.shops[0]).toMatchObject({ id: 's1', letter: 'A', name: '空港', rates: [{ from: 'USD', to: 'JPY', form: 'perFrom', value: '150' }] });
    expect(state.shops[1]!.letter).toBe('B');
  });

  it('新しい形はそのまま読む', () => {
    const state = validateFee({ from: 'JPY', to: 'VND', base: 'give', give: '', receive: '', shops })!;
    expect(state.shops.map((s) => s.rates.length)).toEqual([3, 1]);
  });
});
