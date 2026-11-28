// 米ドル基準のレートの表から、任意の 2 通貨のレートを出す（R-CONV-02）。
// サーバーとアプリで共通の、レートの応答の形と検証（R-RATE-02、設計書 9.1 節）。
import { sanitizeRates } from './ratesMerge.js';

export type RateTable = Readonly<Record<string, number>>;
export type RatesSource = 'oxr' | 'frankfurter';

export interface RatesPayload {
  /** 形の版の番号。サーバーとアプリで形が変わったら上げる */
  v: 1;
  base: 'USD';
  source: RatesSource;
  /** データ自体の時点（ミリ秒）。混ぜたときは一番古いもの */
  dataAt: number;
  /** サーバーが取得元から取った時刻（ミリ秒） */
  fetchedAt: number;
  /** Frankfurter の値に置き換えた通貨 */
  replaced: string[];
  /** 2 つの取得元がずれていて、確かめられなかった通貨 */
  unverified: string[];
  rates: RateTable;
}

/** 端末に保存するときの形。受け取った時刻も持つ（端末の時計の狂いへの備え） */
export interface StoredRates {
  payload: RatesPayload;
  receivedAt: number;
}

/** 1 from あたり何 to か。どちらかのレートが無ければ undefined */
export function crossRate(rates: RateTable, from: string, to: string): number | undefined {
  const f = rates[from];
  const t = rates[to];
  if (f === undefined || t === undefined || !(f > 0) || !(t > 0)) return undefined;
  return t / f;
}

export function convert(rates: RateTable, amount: number, from: string, to: string): number | undefined {
  const r = crossRate(rates, from, to);
  return r === undefined ? undefined : amount * r;
}

const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;

/** 受け取ったレートの応答の形を確かめる。形が違えば undefined */
export function parseRatesPayload(value: unknown, now: number): RatesPayload | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const v = value as Record<string, unknown>;
  if (v.v !== 1 || v.base !== 'USD') return undefined;
  if (v.source !== 'oxr' && v.source !== 'frankfurter') return undefined;
  for (const t of [v.dataAt, v.fetchedAt]) {
    if (typeof t !== 'number' || !Number.isFinite(t) || t > now + FUTURE_TOLERANCE_MS) return undefined;
  }
  const strings = (x: unknown): string[] | undefined =>
    Array.isArray(x) && x.every((c) => typeof c === 'string') ? (x as string[]) : undefined;
  const replaced = strings(v.replaced);
  const unverified = strings(v.unverified);
  if (!replaced || !unverified) return undefined;
  const rates = sanitizeRates(v.rates);
  if (rates.USD !== 1 || Object.keys(rates).length < 30) return undefined;
  return {
    v: 1,
    base: 'USD',
    source: v.source,
    dataAt: v.dataAt as number,
    fetchedAt: v.fetchedAt as number,
    replaced,
    unverified,
    rates: { ...rates },
  };
}

export const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

/** レートが古いか（R-RATE-04）。サーバーが取った時刻で判定する。未来の時刻なら受け取った時刻を使う */
export function isStale(stored: StoredRates, now: number): boolean {
  const { fetchedAt } = stored.payload;
  const basis = fetchedAt > now + FUTURE_TOLERANCE_MS ? stored.receivedAt : fetchedAt;
  return now - basis > STALE_AFTER_MS;
}
