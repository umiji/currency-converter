import { describe, expect, it, vi } from 'vitest';
import { CACHE_KEY, FRESH_MS, handleRates, type Deps, type SharedCache } from '../../server/rates';
import { parseRatesPayload, isStale } from '../../src/core/rates';
import currencies from '../../src/data/currencies.json';

const NOW = Date.parse('2026-11-28T03:00:00Z');
const codes = currencies.map((c) => c.code);

function oxrBody(overrides: Record<string, unknown> = {}): unknown {
  const rates: Record<string, unknown> = Object.fromEntries(codes.map((c) => [c, 2]));
  Object.assign(rates, { USD: 1, JPY: 150, ...overrides });
  return { base: 'USD', timestamp: NOW / 1000 - 600, rates };
}

function frBody(overrides: Record<string, number> = {}): unknown {
  return codes
    .filter((c) => c !== 'USD')
    .map((c) => ({ date: '2026-11-27', base: 'USD', quote: c, rate: overrides[c] ?? (c === 'JPY' ? 151 : 2) }));
}

function memoryCache(initial: Record<string, string> = {}): SharedCache & { store: Record<string, string>; logs: string[] } {
  const store = { ...initial };
  const logs: string[] = [];
  return {
    store,
    logs,
    get: async (k) => store[k] ?? null,
    set: async (k, v) => {
      store[k] = v;
    },
    pushLog: async (_k, v) => {
      logs.push(v);
    },
  };
}

function deps(opts: { oxr?: unknown; fr?: unknown; oxrFail?: boolean; frFail?: boolean; key?: string; cache?: SharedCache }): Deps & { fetchMock: ReturnType<typeof vi.fn>; logs: string[] } {
  const logs: string[] = [];
  const fetchMock = vi.fn(async (url: string | URL | Request) => {
    const u = String(url);
    if (u.includes('openexchangerates')) {
      if (opts.oxrFail) return new Response('{"error":true}', { status: 429 });
      return Response.json(opts.oxr ?? oxrBody());
    }
    if (opts.frFail) return new Response('', { status: 500 });
    return Response.json(opts.fr ?? frBody());
  });
  return {
    fetch: fetchMock as unknown as typeof fetch,
    now: () => NOW,
    oxrAppId: 'key' in opts ? opts.key : 'SECRET_APP_ID',
    cache: opts.cache,
    cacheHeaders: (kind) => ({ 'X-Cache-Kind': kind }),
    log: (m) => logs.push(m),
    fetchMock,
    logs,
  };
}

const get = (path = '/api/rates', method = 'GET'): Request => new Request(`https://example.com${path}`, { method });

describe('/api/rates', () => {
  it('Open Exchange Rates を主にして返す。応答はアプリの検証を通る', async () => {
    const d = deps({});
    const res = await handleRates(get(), d);
    expect(res.status).toBe(200);
    const body = await res.json();
    const payload = parseRatesPayload(body, NOW)!;
    expect(payload.source).toBe('oxr');
    expect(payload.rates.JPY).toBe(150);
    expect(payload.fetchedAt).toBe(NOW);
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('キーは見出しで渡し、URL に含めない', async () => {
    const d = deps({});
    await handleRates(get(), d);
    const oxrCall = d.fetchMock.mock.calls.find(([u]) => String(u).includes('openexchangerates'))!;
    expect(String(oxrCall[0])).not.toContain('SECRET_APP_ID');
    expect((oxrCall[1] as RequestInit).headers).toEqual({ Authorization: 'Token SECRET_APP_ID' });
  });

  it('問い合わせ文字列が付くと 400 で、外部への問い合わせは 0 回', async () => {
    const d = deps({});
    const res = await handleRates(get('/api/rates?x=1'), d);
    expect(res.status).toBe(400);
    expect(d.fetchMock).not.toHaveBeenCalled();
  });

  it('GET と HEAD 以外は 405', async () => {
    const d = deps({});
    expect((await handleRates(get('/api/rates', 'POST'), d)).status).toBe(405);
    expect(d.fetchMock).not.toHaveBeenCalled();
  });

  it('Q1: Open Exchange Rates が失敗したら Frankfurter で返す', async () => {
    const d = deps({ oxrFail: true });
    const body = await (await handleRates(get(), d)).json();
    expect(body.source).toBe('frankfurter');
    expect(body.rates.JPY).toBe(151);
    expect(d.logs).toContain('oxr fetch failed');
  });

  it('キーが無ければ Frankfurter だけで返し、Open Exchange Rates には問い合わせない', async () => {
    const d = deps({ key: undefined });
    const body = await (await handleRates(get(), d)).json();
    expect(body.source).toBe('frankfurter');
    expect(d.fetchMock.mock.calls.some(([u]) => String(u).includes('openexchangerates'))).toBe(false);
  });

  it('両方失敗し、前回の値も無ければ 502 と no-store', async () => {
    const res = await handleRates(get(), deps({ oxrFail: true, frFail: true }));
    expect(res.status).toBe(502);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('記録にキーや URL を出さない', async () => {
    const d = deps({ oxrFail: true, frFail: true });
    await handleRates(get(), d);
    expect(d.logs.join('\n')).not.toMatch(/SECRET_APP_ID|https?:/);
  });

  it('想定外の通貨コード・不正な値・未来の時刻は捨てる', async () => {
    const bad = oxrBody({ __proto__: 5, ZZZ: 3, EUR: -1 });
    const d = deps({ oxr: bad });
    const body = await (await handleRates(get(), d)).json();
    expect(body.rates.ZZZ).toBeUndefined();
    expect(body.rates.EUR).toBe(2); // Frankfurter で補われる
    expect(body.replaced).toContain('EUR');

    const future = { base: 'USD', timestamp: NOW / 1000 + 3600, rates: (oxrBody() as { rates: unknown }).rates };
    const body2 = await (await handleRates(get(), deps({ oxr: future }))).json();
    expect(body2.source).toBe('frankfurter');
  });

  it('1.5 倍以上ずれた通貨: 前回が無ければ確かめられない、前回に近いほうを採る', async () => {
    const d = deps({ fr: frBody({ JPY: 99 }) });
    const body = await (await handleRates(get(), d)).json();
    expect(body.rates.JPY).toBe(150);
    expect(body.unverified).toEqual(['JPY']);

    const prev = { v: 1, base: 'USD', source: 'oxr', dataAt: NOW - 7200e3, fetchedAt: NOW - FRESH_MS - 1000, replaced: [], unverified: [], rates: { USD: 1, JPY: 100 } };
    const cache = memoryCache({ [CACHE_KEY]: JSON.stringify(prev) });
    const body2 = await (await handleRates(get(), deps({ fr: frBody({ JPY: 99 }), cache }))).json();
    expect(body2.rates.JPY).toBe(99);
    expect(body2.replaced).toContain('JPY');

    // 境目: 1.5 倍ちょうどはずれとみなす、1.49 倍はずれとみなさない
    const b3 = await (await handleRates(get(), deps({ fr: frBody({ JPY: 100 }) }))).json();
    expect(b3.unverified).toEqual(['JPY']);
    const b4 = await (await handleRates(get(), deps({ fr: frBody({ JPY: 150 / 1.49 }) }))).json();
    expect(b4.unverified).toEqual([]);
  });

  it('共有の保存先に新しい値があれば、外部に問い合わせない', async () => {
    const fresh = { v: 1, base: 'USD', source: 'oxr', dataAt: NOW - 600e3, fetchedAt: NOW - 60e3, replaced: [], unverified: [], rates: { USD: 1, JPY: 149 } };
    const cache = memoryCache({ [CACHE_KEY]: JSON.stringify(fresh) });
    const d = deps({ cache });
    const body = await (await handleRates(get(), d)).json();
    expect(body.rates.JPY).toBe(149);
    expect(d.fetchMock).not.toHaveBeenCalled();
  });

  it('古ければ取り直して保存し、記録を残す', async () => {
    const cache = memoryCache();
    await handleRates(get(), deps({ cache }));
    expect(JSON.parse(cache.store[CACHE_KEY]!).fetchedAt).toBe(NOW);
    expect(JSON.parse(cache.logs[0]!).source).toBe('oxr');
  });

  it('両方止まっても、前回の値があれば返す', async () => {
    const old = { v: 1, base: 'USD', source: 'oxr', dataAt: NOW - 9e6, fetchedAt: NOW - 8e6, replaced: [], unverified: [], rates: { USD: 1, JPY: 148 } };
    const cache = memoryCache({ [CACHE_KEY]: JSON.stringify(old) });
    const res = await handleRates(get(), deps({ oxrFail: true, frFail: true, cache }));
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Cache-Kind')).toBe('fallback');
    expect((await res.json()).rates.JPY).toBe(148);
  });
});

describe('アプリ側の検証と古さの判定（R-RATE-04）', () => {
  const base = { v: 1, base: 'USD', source: 'oxr', dataAt: NOW - 3600e3, fetchedAt: NOW, replaced: [], unverified: [], rates: Object.fromEntries([['USD', 1], ...codes.slice(0, 40).map((c) => [c, 2])]) };
  it('未来の時刻は捨てる', () => {
    expect(parseRatesPayload({ ...base, fetchedAt: NOW + 3600e3 }, NOW)).toBeUndefined();
    expect(parseRatesPayload(base, NOW)).toBeDefined();
  });
  it('AC-06: 25 時間たつと古い', () => {
    const stored = { payload: parseRatesPayload(base, NOW)!, receivedAt: NOW };
    expect(isStale(stored, NOW + 23 * 3600e3)).toBe(false);
    expect(isStale(stored, NOW + 25 * 3600e3)).toBe(true);
  });
});
