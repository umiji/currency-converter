// 最新のレートの検証と合わせ方（R-RATE-02、設計書 4.3 節・DD-05・9.1 節）。
// サーバー側の処理と試験から使う。画面や端末の機能に頼らない。
import { isSupported } from './currencies.js';

export type RateMap = Record<string, number>;

export const DIVERGENCE_RATIO = 1.5;
const FUTURE_TOLERANCE_MS = 5 * 60 * 1000;

/** 一覧にある通貨だけ、0 より大きい有限の数だけを残す（__proto__ などの想定外の名前は捨てる） */
export function sanitizeRates(raw: unknown): RateMap {
  const out: RateMap = Object.create(null) as RateMap;
  if (typeof raw !== 'object' || raw === null) return out;
  for (const [code, rate] of Object.entries(raw as Record<string, unknown>)) {
    if (code !== 'USD' && !isSupported(code)) continue;
    if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) continue;
    out[code] = rate;
  }
  return out;
}

export interface SourceRates {
  rates: RateMap;
  /** データの時点（ミリ秒） */
  dataAt: number;
}

/** Open Exchange Rates の応答（{ timestamp, base, rates }）を読む */
export function parseOxr(value: unknown, now: number): SourceRates | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const v = value as Record<string, unknown>;
  if (v.base !== 'USD' || typeof v.timestamp !== 'number') return undefined;
  const dataAt = v.timestamp * 1000;
  if (!Number.isFinite(dataAt) || dataAt > now + FUTURE_TOLERANCE_MS) return undefined;
  const rates = sanitizeRates(v.rates);
  rates.USD = 1;
  if (Object.keys(rates).length < 100) return undefined;
  return { rates, dataAt };
}

/** Frankfurter の最新の応答（[{ date, base, quote, rate }]）を読む */
export function parseFrankfurterLatest(value: unknown, now: number): SourceRates | undefined {
  if (!Array.isArray(value)) return undefined;
  const raw: Record<string, number> = {};
  let oldest = Infinity;
  for (const row of value) {
    if (typeof row !== 'object' || row === null) continue;
    const r = row as Record<string, unknown>;
    if (r.base !== 'USD' || typeof r.quote !== 'string' || typeof r.rate !== 'number') continue;
    if (typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) continue;
    if (!isSupported(r.quote)) continue;
    raw[r.quote] = r.rate;
    const t = Date.parse(`${r.date}T16:00:00Z`); // 欧州中央銀行の公表の頃（推定）
    if (t < oldest) oldest = t;
  }
  const rates = sanitizeRates(raw);
  rates.USD = 1;
  if (Object.keys(rates).length < 30 || !Number.isFinite(oldest)) return undefined;
  return { rates, dataAt: Math.min(oldest, now) };
}

export interface Merged {
  source: 'oxr' | 'frankfurter';
  rates: RateMap;
  dataAt: number;
  /** Frankfurter の値に置き換えた通貨 */
  replaced: string[];
  /** 2 つの取得元がずれていて、どちらが正しいか確かめられなかった通貨 */
  unverified: string[];
}

function diverges(a: number, b: number): boolean {
  return Math.max(a, b) / Math.min(a, b) >= DIVERGENCE_RATIO;
}

/**
 * 2 つの取得元を合わせる。
 * - Open Exchange Rates があればそれを主にする。無い通貨は Frankfurter で補う
 * - 1.5 倍以上ずれた通貨は、前回の値に近いほうを採る。前回が無ければ Open Exchange Rates を採り、unverified に入れる
 */
export function mergeRates(oxr: SourceRates | undefined, fr: SourceRates | undefined, previous: RateMap | undefined): Merged | undefined {
  if (!oxr && !fr) return undefined;
  if (!oxr) return { source: 'frankfurter', rates: { ...fr!.rates }, dataAt: fr!.dataAt, replaced: [], unverified: [] };
  const rates: RateMap = { ...oxr.rates };
  const replaced: string[] = [];
  const unverified: string[] = [];
  let dataAt = oxr.dataAt;
  if (fr) {
    for (const [code, frRate] of Object.entries(fr.rates)) {
      const oxrRate = rates[code];
      if (oxrRate === undefined) {
        rates[code] = frRate;
        replaced.push(code);
        dataAt = Math.min(dataAt, fr.dataAt);
        continue;
      }
      if (!diverges(oxrRate, frRate)) continue;
      const prev = previous?.[code];
      if (prev !== undefined && prev > 0) {
        const closerToFr = Math.max(frRate, prev) / Math.min(frRate, prev) < Math.max(oxrRate, prev) / Math.min(oxrRate, prev);
        if (closerToFr) {
          rates[code] = frRate;
          replaced.push(code);
          dataAt = Math.min(dataAt, fr.dataAt);
        }
      } else {
        unverified.push(code);
      }
    }
  }
  return { source: 'oxr', rates, dataAt, replaced: replaced.sort(), unverified: unverified.sort() };
}
