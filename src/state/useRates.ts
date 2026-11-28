// 最新のレートの取得と保存（R-RATE、R-OFF-02〜04、設計書 4.2・9.2 節）。
// 圏外かどうかは、実際に取りに行った結果で決める（navigator.onLine は使わない）。
import { useCallback, useEffect, useRef, useState } from 'react';
import { parseRatesPayload, type StoredRates } from '../core/rates';
import { load, save } from '../platform/storage';

export const RATES_URL = `${import.meta.env.VITE_API_BASE ?? ''}/api/rates`;
const REFRESH_AFTER_MS = 10 * 60 * 1000;

export type Connectivity = 'unknown' | 'online' | 'offline';

export interface RatesState {
  stored: StoredRates | undefined;
  loaded: boolean;
  connectivity: Connectivity;
  refreshing: boolean;
  refresh: () => Promise<void>;
}

function validateStored(raw: unknown): StoredRates | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  const payload = parseRatesPayload(r.payload, Date.now() + 365 * 24 * 3600e3);
  if (!payload || typeof r.receivedAt !== 'number') return undefined;
  return { payload, receivedAt: r.receivedAt };
}

export function useRates(): RatesState {
  const [stored, setStored] = useState<StoredRates>();
  const [loaded, setLoaded] = useState(false);
  const [connectivity, setConnectivity] = useState<Connectivity>('unknown');
  const [refreshing, setRefreshing] = useState(false);
  const lastAttempt = useRef(0);
  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setRefreshing(true);
    lastAttempt.current = Date.now();
    try {
      const res = await fetch(RATES_URL, { cache: 'no-store' });
      if (!res.ok) throw new Error(String(res.status));
      const payload = parseRatesPayload(await res.json(), Date.now());
      if (!payload) throw new Error('invalid');
      const next: StoredRates = { payload, receivedAt: Date.now() };
      setStored(next);
      setConnectivity('online');
      await save('rates', next);
    } catch (e: unknown) {
      // 応答の中身がおかしい場合は繋がってはいる。通信できなかった場合だけ圏外とみなす
      setConnectivity(e instanceof TypeError ? 'offline' : 'online');
    } finally {
      inFlight.current = false;
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const s = await load('rates', validateStored);
      if (!cancelled) {
        if (s) setStored(s);
        setLoaded(true);
      }
      await refresh();
    })();
    const onVisible = (): void => {
      if (document.visibilityState === 'visible' && Date.now() - lastAttempt.current > REFRESH_AFTER_MS) void refresh();
    };
    const onOnline = (): void => void refresh();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, [refresh]);

  return { stored, loaded, connectivity, refreshing, refresh };
}
