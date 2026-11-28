import { describe, expect, it } from 'vitest';
import { cardResult, looksInverted, shopResult, sortByReceived } from '../../src/core/fee';
import { roundUpFriendly, suggestedPercents, tipResult, tipsFor } from '../../src/core/tip';

const close = (x: number | undefined, y: number, d = 2): void => {
  expect(x).toBeDefined();
  expect(x!).toBeCloseTo(y, d);
};

describe('両替所の手数料（R-FEE）', () => {
  it('AC-08: 100 米ドル、参考 150、両替所 140', () => {
    const r = shopResult(100, 150, 'perFrom', 140)!;
    close(r.received, 14000);
    close(r.loss, 1000);
    close(r.lossPercent, 6.6667);
  });

  it('AC-09: 受け取った額 14,000 円の形でも同じ', () => {
    const r = shopResult(100, 150, 'received', 14000)!;
    close(r.lossPercent, 6.6667);
  });

  it('AC-10: 参考レートより良いとマイナス', () => {
    const r = shopResult(100, 150, 'perFrom', 155)!;
    close(r.received, 15500);
    close(r.loss, -500);
    close(r.lossPercent, -3.3333);
  });

  it('「1 B あたり x A」の形: 100,000 円を米ドルに、1 米ドル = 155 円', () => {
    const r = shopResult(100000, 1 / 150, 'perTo', 155)!;
    close(r.received, 645.16);
    close(r.reference, 666.67);
    close(r.loss, 21.51);
    close(r.lossPercent, 3.2258);
  });

  it('再両替: 14,000 円を米ドルに、1 米ドル = 155 円', () => {
    const r = shopResult(14000, 1 / 150, 'perTo', 155)!;
    close(r.received, 90.32);
    close(r.reference, 93.33);
    close(r.lossPercent, 3.2258);
  });

  it('カード 3%: 受取 14,563 円、目減り 2.91%', () => {
    const r = cardResult(100, 150, 3)!;
    close(r.received, 14563.11);
    close(r.lossPercent, 2.9126);
  });

  it('比べる相手を受け取れる額の多い順に並べる', () => {
    const items = [
      { id: 'shop', label: 'A', result: shopResult(100, 150, 'perFrom', 140)! },
      { id: 'card', label: 'Card', result: cardResult(100, 150, 3)! },
    ];
    expect(sortByReceived(items).map((i) => i.id)).toEqual(['card', 'shop']);
    expect(items[0]!.id).toBe('shop'); // 元の配列は変えない
  });

  it('0 や空は「―」（undefined）', () => {
    expect(shopResult(0, 150, 'perFrom', 140)).toBeUndefined();
    expect(shopResult(100, 150, 'perFrom', 0)).toBeUndefined();
    expect(shopResult(100, 150, 'perTo', 0)).toBeUndefined();
    expect(shopResult(100, 150, 'perFrom', NaN)).toBeUndefined();
    expect(shopResult(100, 150, 'received', 0)!.lossPercent).toBe(100);
  });

  it('入力の向きの取り違えを見つける', () => {
    expect(looksInverted('perFrom', 1 / 140, 150)).toBe(true);
    expect(looksInverted('perFrom', 140, 150)).toBe(false);
    expect(looksInverted('perTo', 140, 1 / 150)).toBe(false);
    expect(looksInverted('perTo', 0.0071, 1 / 150)).toBe(true);
  });
});

describe('チップと割り勘（R-TIP）', () => {
  it('100 米ドル、15%、3 人 → 1 人 38.34（最小の単位に切り上げ）', () => {
    const r = tipResult(100, 15, 3, 'USD', false)!;
    close(r.tip, 15);
    close(r.total, 115);
    expect(r.perPerson).toBe(38.34);
  });

  it('1,234 円、10%', () => {
    const r = tipResult(1234, 10, 1, 'JPY', false)!;
    close(r.tip, 123.4);
    expect(r.perPerson).toBe(1358);
  });

  it('払いやすい単位に切り上げ', () => {
    expect(roundUpFriendly(23.4, 'USD')).toBe(24);
    expect(roundUpFriendly(1234, 'JPY')).toBe(1300);
    expect(roundUpFriendly(0.42, 'USD')).toBeCloseTo(0.42, 5);
  });

  it('人数 0・支払い 0 は「―」', () => {
    expect(tipResult(100, 15, 0, 'USD', false)).toBeUndefined();
    expect(tipResult(0, 15, 2, 'USD', false)).toBeUndefined();
    expect(tipResult(100, 15, 1.5, 'USD', false)).toBeUndefined();
  });

  it('チップのデータ: 日本は不要、米国は 15〜20%、無い国は undefined', () => {
    expect(tipsFor('JP')!.restaurant.level).toBe('not_expected');
    expect(tipsFor('US')!.restaurant.pct).toEqual([15, 20]);
    expect(tipsFor('ZZ')).toBeUndefined();
    expect(suggestedPercents(tipsFor('US')!.restaurant)).toEqual([15, 18, 20]);
  });
});
