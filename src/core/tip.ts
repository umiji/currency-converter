// チップと割り勘の計算（R-TIP-01〜06）。
import tipsData from '../data/tips.json';
import { currencyDigits } from './format';

export type TipLevel = 'expected' | 'customary' | 'round_up' | 'optional' | 'not_expected';
export type TipScene = 'restaurant' | 'taxi' | 'porter' | 'housekeeping';
export const TIP_SCENES: readonly TipScene[] = ['restaurant', 'taxi', 'porter', 'housekeeping'];

export interface SceneCustom {
  level: TipLevel;
  /** 相場の割合（%）の幅 */
  pct?: [number, number];
  /** 相場の額（現地の通貨）の幅。porter は荷物 1 つあたり、housekeeping は 1 日あたり */
  amount?: [number, number];
  /** サービス料が含まれていなければ、の条件付き */
  ifNoServiceCharge?: boolean;
  /** サービス料が含まれていることが多い */
  serviceChargeUsual?: boolean;
}

export interface CountryTips {
  src: string;
  restaurant: SceneCustom;
  taxi: SceneCustom;
  porter: SceneCustom;
  housekeeping: SceneCustom;
}

export interface TipSource {
  title: string;
  url: string;
}

interface TipsFile {
  version: number;
  checked: string;
  sources: Record<string, TipSource>;
  countries: Record<string, CountryTips>;
}

const data = tipsData as unknown as TipsFile;

export const TIPS_CHECKED_DATE: string = data.checked;

export function tipsFor(country: string | undefined): CountryTips | undefined {
  if (!country) return undefined;
  return data.countries[country];
}

export function tipSource(tips: CountryTips): TipSource | undefined {
  return data.sources[tips.src];
}

export function countriesWithTips(): string[] {
  return Object.keys(data.countries);
}

/** 割合の提案（相場の幅から 3 つ） */
export function suggestedPercents(custom: SceneCustom | undefined): number[] {
  if (!custom?.pct) return [10, 15, 20];
  const [lo, hi] = custom.pct;
  if (lo === hi) return [lo];
  const mid = Math.round((lo + hi) / 2);
  return [...new Set([lo, mid, hi])].filter((p) => p > 0);
}

export interface TipResult {
  tip: number;
  total: number;
  perPerson: number;
}

/** 額を、その通貨の最小の単位に切り上げる */
function ceilToMinor(value: number, currency: string): number {
  const f = 10 ** currencyDigits(currency);
  return Math.ceil(Math.round(value * f * 1e6) / 1e6) / f;
}

/**
 * 「払いやすい単位」に切り上げる（R-TIP-05）。額の桁に合わせて、上から 2 桁目の単位で切り上げる。
 * 例: 23.4 → 24、1,234 → 1,300。ただし最小の単位より細かくはしない。
 */
export function roundUpFriendly(value: number, currency: string): number {
  if (!(value > 0)) return value;
  const minor = 10 ** -currencyDigits(currency);
  const step = Math.max(minor, 10 ** (Math.floor(Math.log10(value)) - 1));
  return Math.ceil(Math.round((value / step) * 1e6) / 1e6) * step;
}

/** bill: 支払いの額、pct: チップの割合（%）、people: 人数。入力が正しくなければ undefined */
export function tipResult(bill: number, pct: number, people: number, currency: string, roundUp: boolean): TipResult | undefined {
  if (!(bill > 0) || !(pct >= 0) || !Number.isFinite(pct) || !Number.isInteger(people) || people < 1) return undefined;
  const tip = (bill * pct) / 100;
  const total = bill + tip;
  const raw = total / people;
  const perPerson = roundUp ? roundUpFriendly(raw, currency) : ceilToMinor(raw, currency);
  return { tip, total, perPerson };
}
