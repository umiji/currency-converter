// Vercel のサーバー側の処理の入口。中身は server/rates.ts（置き場所に頼らない）。
// 置き場所に固有なのは、環境変数の読み方と、取っておく指示の見出しだけ。
import { handleRates, upstashCache } from '../server/rates.js';

const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
// Vercel の Upstash 連携が作る名前と、Upstash の標準の名前の両方を受ける
const redisUrl = env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL;
const redisToken = env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN;
const cache = redisUrl && redisToken ? upstashCache(redisUrl, redisToken, fetch) : undefined;

// 共有の保存先があるときは、配信網に短く取っておく（新しさのため）。無いときは 1 時間（問い合わせの回数を抑えるため）
const cdnSeconds = cache ? 600 : 3600;

export function GET(request: Request): Promise<Response> {
  return handleRates(request, {
    fetch,
    now: Date.now,
    oxrAppId: env.OXR_APP_ID || undefined,
    cache,
    cacheHeaders: (kind) => ({
      'Cache-Control': 'no-cache',
      'Vercel-CDN-Cache-Control': kind === 'fresh' ? `max-age=${cdnSeconds}, stale-while-revalidate=60` : 'max-age=300',
    }),
    log: (m) => console.warn(`[rates] ${m}`),
  });
}

export { GET as HEAD, GET as OPTIONS };
