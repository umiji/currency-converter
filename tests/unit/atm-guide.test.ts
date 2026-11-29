// 海外キャッシングのガイドのデータ（T-010、T-011）
import { describe, expect, it } from 'vitest';
import { ATM_ABOUT, ATM_COSTS, ATM_PITFALLS, ATM_PREP, ATM_SOURCES, ATM_STEPS, COUNTRY_GUIDES, atmGuideFor, cashAdvanceInterest, type Text } from '../../src/data/atmGuide';

const allTexts = (): Text[] => {
  const items = [...ATM_ABOUT, ...ATM_COSTS, ...ATM_STEPS, ...ATM_PITFALLS, ...COUNTRY_GUIDES.flatMap((g) => g.tips)];
  return [
    ...items.flatMap((i) => [i.title, ...(i.body ? [i.body] : [])]),
    ...ATM_PREP,
    ...COUNTRY_GUIDES.flatMap((g) => [...(g.name ? [g.name] : []), ...g.facts.flatMap((f) => [f.label, f.value])]),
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

  it('出典は https で、どの国の情報も出典を持つ', () => {
    for (const s of Object.values(ATM_SOURCES)) expect(new URL(s.url).protocol).toBe('https:');
    for (const g of COUNTRY_GUIDES) expect(ATM_SOURCES[g.src]).toBeDefined();
  });

  it('国ごとにラベルを引く。一覧に無い国は「情報なし」', () => {
    expect(atmGuideFor('TH')).toMatchObject({ label: 'special', guide: { id: 'TH' } });
    expect(atmGuideFor('ES')).toMatchObject({ label: 'special', guide: { id: 'EU' } });
    expect(atmGuideFor('TW')).toMatchObject({ label: 'general', guide: { id: 'TW' } });
    expect(atmGuideFor('BR')).toEqual({ label: 'noInfo' });
  });

  it('special だけが国ごとの注意点を持ち、2 つ以上の国に当てはまる情報には地域の名前がある', () => {
    for (const g of COUNTRY_GUIDES) {
      if (g.label === 'general') expect(g.tips).toEqual([]);
      if (g.label === 'special') expect(g.tips.length).toBeGreaterThan(0);
      if (g.countries.length > 1) expect(g.name).toBeDefined();
    }
  });

  it('1 つの国が 2 つの情報に入っていない', () => {
    const all = COUNTRY_GUIDES.flatMap((g) => g.countries);
    expect(new Set(all).size).toBe(all.length);
  });

  it('利息は日割り（10 万円・年 18%・30 日で約 1,479 円）', () => {
    expect(cashAdvanceInterest(100000, 18, 30)).toBeCloseTo(1479.45, 1);
    expect(cashAdvanceInterest(100000, 18, 0)).toBe(0);
  });
});
