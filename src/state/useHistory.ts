// グラフの履歴（設計書 4.4・9.2 節、DD-02）。
// 保存してあるデータは、古さに関係なくまず表示する。取り直せたら差し替える。
import { useEffect, useState } from 'react';
import { addDays, HISTORY_FRESH_MS, invert, pairKey, parseFrankfurterSeries, type History, type Point } from '../core/history';
import { load, save } from '../platform/storage';

const FRANKFURTER = 'https://api.frankfurter.dev/v2/rates';

export type HistoryStatus = 'loading' | 'ready' | 'offlineNoData' | 'error';

export interface HistoryState {
  points: Point[];
  status: HistoryStatus;
  /** 表示しているデータを取った時刻 */
  fetchedAt?: number;
}

function validateHistory(raw: unknown): History | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  if (r.v !== 1 || typeof r.base !== 'string' || typeof r.quote !== 'string' || typeof r.fetchedAt !== 'number') return undefined;
  const points = parseFrankfurterSeries(
    Array.isArray(r.points) ? r.points.map((p) => ({ ...(p as object), base: r.base, quote: r.quote })) : undefined,
    r.base,
    r.quote,
  );
  return points ? { v: 1, base: r.base, quote: r.quote, fetchedAt: r.fetchedAt, points } : undefined;
}

export function useHistory(from: string, to: string): HistoryState {
  const [state, setState] = useState<HistoryState>({ points: [], status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    const { key, base, quote, inverted } = pairKey(from, to);
    const show = (h: History, status: HistoryStatus): void => {
      if (!cancelled) setState({ points: inverted ? invert(h.points) : h.points, status, fetchedAt: h.fetchedAt });
    };
    setState({ points: [], status: 'loading' });
    void (async () => {
      if (from === to) {
        setState({ points: [], status: 'error' });
        return;
      }
      const cached = await load(key, validateHistory);
      if (cached) show(cached, 'ready');
      if (cached && Date.now() - cached.fetchedAt < HISTORY_FRESH_MS) return;
      try {
        const today = new Date().toISOString().slice(0, 10);
        const url = `${FRANKFURTER}?from=${addDays(today, -1826)}&to=${today}&base=${base}&quotes=${quote}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(String(res.status));
        const points = parseFrankfurterSeries(await res.json(), base, quote);
        if (!points || points.length === 0) throw new Error('empty');
        const h: History = { v: 1, base, quote, fetchedAt: Date.now(), points };
        show(h, 'ready');
        await save(key, { ...h, points: h.points.map((p) => ({ date: p.date, rate: p.rate })) });
      } catch (e: unknown) {
        if (cancelled || cached) return;
        setState({ points: [], status: e instanceof TypeError ? 'offlineNoData' : 'error' });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [from, to]);

  return state;
}
