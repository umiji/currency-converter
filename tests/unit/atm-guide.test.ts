// 海外キャッシングのガイドのデータ（T-010）
import { describe, expect, it } from 'vitest';
import { ATM_ABOUT, ATM_COSTS, ATM_PITFALLS, ATM_PREP, ATM_SOURCES, ATM_STEPS, SPECIAL_REGIONS, cashAdvanceInterest, regionForCountry, type Text } from '../../src/data/atmGuide';

const allTexts = (): Text[] => {
  const items = [...ATM_ABOUT, ...ATM_COSTS, ...ATM_STEPS, ...ATM_PITFALLS, ...SPECIAL_REGIONS.flatMap((r) => r.tips)];
  return [
    ...items.flatMap((i) => [i.title, ...(i.body ? [i.body] : [])]),
    ...ATM_PREP,
    ...SPECIAL_REGIONS.flatMap((r) => [...(r.name ? [r.name] : []), ...r.facts.flatMap((f) => [f.label, f.value])]),
  ];
};

describe('海外キャッシングのガイド', () => {
  it('文はすべて日本語と英語がそろい、英語に日本語が混ざらない', () => {
    for (const text of allTexts()) {
      expect(text.ja.trim()).not.toBe('');
      expect(text.en.trim()).not.toBe('');
      expect(text.en).not.toMatch(/[぀-ヿ一-鿿]/);
    }
  });

  it('出典は https で、どの地域も出典を持つ', () => {
    for (const s of Object.values(ATM_SOURCES)) expect(new URL(s.url).protocol).toBe('https:');
    for (const r of SPECIAL_REGIONS) expect(ATM_SOURCES[r.src]).toBeDefined();
  });

  it('現在地の国から特殊な地域を選ぶ。特殊でない国は一般', () => {
    expect(regionForCountry('TH')?.id).toBe('TH');
    expect(regionForCountry('ES')?.id).toBe('EU');
    expect(regionForCountry('GB')?.id).toBe('EU');
    expect(regionForCountry('AU')).toBeUndefined();
    expect(regionForCountry(undefined)).toBeUndefined();
  });

  it('1 つの国が 2 つの地域に入っていない', () => {
    const all = SPECIAL_REGIONS.flatMap((r) => r.countries);
    expect(new Set(all).size).toBe(all.length);
  });

  it('利息は日割り（10 万円・年 18%・30 日で約 1,479 円）', () => {
    expect(cashAdvanceInterest(100000, 18, 30)).toBeCloseTo(1479.45, 1);
    expect(cashAdvanceInterest(100000, 18, 0)).toBe(0);
  });
});
