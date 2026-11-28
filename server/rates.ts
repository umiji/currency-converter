// /api/rates の中身（設計書 4.2・4.3・9.1 節、DD-04・DD-05）。
// Web の標準の書き方（Request / Response）だけで書き、Vercel にも Cloudflare にも置けるようにする（R-PLAT-05）。
// 置き場所ごとに違うのは、取っておく指示の見出し（cacheHeaders）だけ。
import type { RatesPayload } from '../src/core/rates.js';
import { mergeRates, parseFrankfurterLatest, parseOxr, type RateMap } from '../src/core/ratesMerge.js';

export interface SharedCache {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
  /** 記録を先頭に足し、max 件までに切り詰める */
  pushLog(key: string, value: string, max: number): Promise<void>;
}

export interface Deps {
  fetch: typeof fetch;
  now: () => number;
  /** Open Exchange Rates の app id（無ければ Frankfurter だけで返す） */
  oxrAppId?: string;
  /** 共有の保存先（無ければ、配信網に取っておくだけで動く） */
  cache?: SharedCache;
  /** 置き場所ごとの取っておく指示 */
  cacheHeaders: (kind: 'fresh' | 'fallback') => Record<string, string>;
  log?: (message: string) => void;
}

export const CACHE_KEY = 'rates:v1';
export const LOG_KEY = 'rates:log';
/** 共有の保存先の値を、この時間までは新しいとみなす（Open Exchange Rates の無料プランは 1 時間ごとの更新） */
export const FRESH_MS = 55 * 60 * 1000;
const FETCH_TIMEOUT_MS = 8000;

const OXR_URL = 'https://openexchangerates.org/api/latest.json';
const FRANKFURTER_URL = 'https://api.frankfurter.dev/v2/rates?base=USD';

const BASE_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json; charset=utf-8',
  'Access-Control-Allow-Origin': '*',
  'X-Content-Type-Options': 'nosniff',
};

function json(body: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...BASE_HEADERS, ...headers } });
}

async function getJson(deps: Deps, url: string, headers?: Record<string, string>): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await deps.fetch(url, { headers, signal: ctrl.signal });
    if (!res.ok) throw new Error(`status ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function readCached(raw: string | null): RatesPayload | undefined {
  if (!raw) return undefined;
  try {
    const v = JSON.parse(raw) as RatesPayload;
    return v && v.v === 1 && typeof v.fetchedAt === 'number' ? v : undefined;
  } catch {
    return undefined;
  }
}

export async function handleRates(request: Request, deps: Deps): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...BASE_HEADERS, 'Access-Control-Allow-Methods': 'GET, HEAD' } });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return json({ error: 'method_not_allowed' }, 405, { 'Cache-Control': 'no-store' });
  }
  // 問い合わせ文字列で、取っておいた結果を迂回させない（設計書 9.1 節）
  if (new URL(request.url).search !== '') {
    return json({ error: 'no_query_allowed' }, 400, deps.cacheHeaders('fresh'));
  }

  const now = deps.now();
  let previous: RatesPayload | undefined;
  if (deps.cache) {
    try {
      previous = readCached(await deps.cache.get(CACHE_KEY));
    } catch {
      deps.log?.('shared cache read failed');
    }
    if (previous && now - previous.fetchedAt < FRESH_MS) {
      return json(previous, 200, deps.cacheHeaders('fresh'));
    }
  }

  const [oxrRaw, frRaw] = await Promise.allSettled([
    deps.oxrAppId ? getJson(deps, OXR_URL, { Authorization: `Token ${deps.oxrAppId}` }) : Promise.reject(new Error('no key')),
    getJson(deps, FRANKFURTER_URL),
  ]);
  // 外部の URL や応答の中身は記録に出さない（キーの漏れを防ぐ）
  if (oxrRaw.status === 'rejected' && deps.oxrAppId) deps.log?.('oxr fetch failed');
  if (frRaw.status === 'rejected') deps.log?.('frankfurter fetch failed');

  const oxr = oxrRaw.status === 'fulfilled' ? parseOxr(oxrRaw.value, now) : undefined;
  const fr = frRaw.status === 'fulfilled' ? parseFrankfurterLatest(frRaw.value, now) : undefined;
  if (oxrRaw.status === 'fulfilled' && !oxr) deps.log?.('oxr response rejected by validation');
  if (frRaw.status === 'fulfilled' && !fr) deps.log?.('frankfurter response rejected by validation');

  const merged = mergeRates(oxr, fr, previous?.rates as RateMap | undefined);
  if (!merged) {
    if (previous) return json(previous, 200, deps.cacheHeaders('fallback'));
    return json({ error: 'upstream_unavailable' }, 502, { 'Cache-Control': 'no-store' });
  }

  const payload: RatesPayload = {
    v: 1,
    base: 'USD',
    source: merged.source,
    dataAt: merged.dataAt,
    fetchedAt: now,
    replaced: merged.replaced,
    unverified: merged.unverified,
    rates: merged.rates,
  };

  if (deps.cache) {
    try {
      await deps.cache.set(CACHE_KEY, JSON.stringify(payload), 7 * 24 * 3600);
      await deps.cache.pushLog(
        LOG_KEY,
        JSON.stringify({ fetchedAt: now, source: payload.source, dataAt: payload.dataAt, replaced: payload.replaced, unverified: payload.unverified }),
        500,
      );
    } catch {
      deps.log?.('shared cache write failed');
    }
  }
  return json(payload, 200, deps.cacheHeaders('fresh'));
}

/** Upstash Redis の REST の窓口（Cloudflare Workers からも同じ書き方で使える） */
export function upstashCache(url: string, token: string, f: typeof fetch): SharedCache {
  const call = async (command: (string | number)[]): Promise<unknown> => {
    const res = await f(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(command),
    });
    if (!res.ok) throw new Error(`upstash ${res.status}`);
    return ((await res.json()) as { result?: unknown }).result;
  };
  return {
    get: async (key) => {
      const r = await call(['GET', key]);
      return typeof r === 'string' ? r : null;
    },
    set: async (key, value, ttl) => {
      await call(['SET', key, value, 'EX', ttl]);
    },
    pushLog: async (key, value, max) => {
      await call(['LPUSH', key, value]);
      await call(['LTRIM', key, 0, max - 1]);
    },
  };
}
