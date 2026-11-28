// グラフの履歴の扱い（R-CHART-01〜07、設計書 4.4 節・9.2 節）。
import type { ChartRange } from './entitlements';

export interface Point {
  /** YYYY-MM-DD */
  date: string;
  rate: number;
}

export interface History {
  v: 1;
  base: string;
  quote: string;
  /** 取った時刻（ミリ秒） */
  fetchedAt: number;
  points: Point[];
}

export const HISTORY_FRESH_MS = 24 * 60 * 60 * 1000;

/** Frankfurter の時系列の応答を読む。形が違う行は捨てる。日付の順に並べる */
export function parseFrankfurterSeries(value: unknown, base: string, quote: string): Point[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const points: Point[] = [];
  for (const row of value) {
    if (typeof row !== 'object' || row === null) continue;
    const r = row as Record<string, unknown>;
    if (r.base !== base || r.quote !== quote) continue;
    if (typeof r.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.date)) continue;
    if (typeof r.rate !== 'number' || !Number.isFinite(r.rate) || r.rate <= 0) continue;
    points.push({ date: r.date, rate: r.rate });
  }
  points.sort((a, b) => a.date.localeCompare(b.date));
  return points;
}

const RANGE_DAYS: Record<ChartRange, number> = { '7d': 7, '1m': 30, '3m': 91, '6m': 182, '1y': 365, '2y': 730, '5y': 1826 };

/** 選んだ期間を切り出す。today は YYYY-MM-DD */
export function sliceRange(points: readonly Point[], range: ChartRange, today: string): Point[] {
  const from = addDays(today, -RANGE_DAYS[range]);
  return points.filter((p) => p.date >= from);
}

/** 逆向きのペア（R-CHART-05）。同じデータの逆数 */
export function invert(points: readonly Point[]): Point[] {
  return points.map((p) => ({ date: p.date, rate: 1 / p.rate }));
}

export interface Stats {
  first: Point;
  last: Point;
  high: Point;
  low: Point;
  /** 期間の初めからの変化の割合（%） */
  changePercent: number;
}

export function stats(points: readonly Point[]): Stats | undefined {
  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return undefined;
  let high = first;
  let low = first;
  for (const p of points) {
    if (p.rate > high.rate) high = p;
    if (p.rate < low.rate) low = p;
  }
  return { first, last, high, low, changePercent: ((last.rate - first.rate) / first.rate) * 100 };
}

/** 選んだ期間より履歴が短いか（R-CHART-07） */
export function isShorterThan(points: readonly Point[], range: ChartRange, today: string): boolean {
  const first = points[0];
  if (!first) return true;
  return first.date > addDays(today, -RANGE_DAYS[range] + 7);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** ペアの向きをそろえたキー（USD-JPY と JPY-USD を同じ保存にする） */
export function pairKey(a: string, b: string): { key: string; base: string; quote: string; inverted: boolean } {
  const [base, quote] = a < b ? [a, b] : [b, a];
  return { key: `history:${base}-${quote}`, base, quote, inverted: a !== base };
}
