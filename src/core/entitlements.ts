// 機能の利用可否の表（R-PRO-01, 01a, 01b）。
// 画面はこの表を直接は見ない。必ず isEnabled / allowedValues / limit を通す。
// どの機能を Pro 限定にするかは、POLICY を変えるだけで切り替えられる（第 1 段階では全部を無料で使える）。

export type Tier = 'free' | 'pro';

export const CHART_RANGES = ['7d', '1m', '3m', '6m', '1y', '2y', '5y'] as const;
export type ChartRange = (typeof CHART_RANGES)[number];

export type TabId = 'converter' | 'chart' | 'fee' | 'tip' | 'calc' | 'atm';

type FlagRule = { kind: 'flag'; free: boolean; pro: boolean };
type SetRule<T extends string> = { kind: 'set'; free: readonly T[]; pro: readonly T[] };
type LimitRule = { kind: 'limit'; free: number; pro: number };

export interface Policy {
  'tab.converter': FlagRule;
  'tab.chart': FlagRule;
  'tab.fee': FlagRule;
  'tab.tip': FlagRule;
  'tab.calc': FlagRule;
  'tab.atm': FlagRule;
  'chart.ranges': SetRule<ChartRange>;
  'converter.maxCurrencies': LimitRule;
  'fee.maxComparisons': LimitRule;
  'fee.cardComparison': FlagRule;
  /** チップのデータを見られる国。'*' なら全部 */
  'tip.countries': SetRule<string>;
  'ads.show': FlagRule;
}

export type FlagKey = { [K in keyof Policy]: Policy[K] extends FlagRule ? K : never }[keyof Policy];
export type LimitKey = { [K in keyof Policy]: Policy[K] extends LimitRule ? K : never }[keyof Policy];

const ALL = '*';

export const DEFAULT_POLICY: Policy = {
  'tab.converter': { kind: 'flag', free: true, pro: true },
  'tab.chart': { kind: 'flag', free: true, pro: true },
  'tab.fee': { kind: 'flag', free: true, pro: true },
  'tab.tip': { kind: 'flag', free: true, pro: true },
  'tab.calc': { kind: 'flag', free: true, pro: true },
  'tab.atm': { kind: 'flag', free: true, pro: true },
  'chart.ranges': { kind: 'set', free: CHART_RANGES, pro: CHART_RANGES },
  'converter.maxCurrencies': { kind: 'limit', free: Infinity, pro: Infinity },
  'fee.maxComparisons': { kind: 'limit', free: Infinity, pro: Infinity },
  'fee.cardComparison': { kind: 'flag', free: true, pro: true },
  'tip.countries': { kind: 'set', free: [ALL], pro: [ALL] },
  'ads.show': { kind: 'flag', free: false, pro: false },
};

export interface Entitlements {
  tier: Tier;
  isEnabled(key: FlagKey): boolean;
  limit(key: LimitKey): number;
  chartRangeAllowed(range: ChartRange): boolean;
  tipCountryAllowed(country: string): boolean;
}

/** 表と、利用者が無料か Pro かから、問い合わせの窓口を作る（表は試験などで差し替えられる） */
export function createEntitlements(tier: Tier, policy: Policy = DEFAULT_POLICY): Entitlements {
  return {
    tier,
    isEnabled: (key) => policy[key][tier],
    limit: (key) => policy[key][tier],
    chartRangeAllowed: (range) => policy['chart.ranges'][tier].includes(range),
    tipCountryAllowed: (country) => {
      const allowed = policy['tip.countries'][tier];
      return allowed.includes(ALL) || allowed.includes(country);
    },
  };
}

export function tabFlag(tab: TabId): FlagKey {
  return `tab.${tab}` as FlagKey;
}
