import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// 配信の設定のファイルが JSON として読め、安全のための見出しが付いていることを確かめる（実装中に壊れた形で書いた再発の防止）
describe('vercel.json', () => {
  const config = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')) as {
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };
  it('CSP と nosniff が /app/ に付く', () => {
    const app = config.headers.find((h) => h.source === '/app/(.*)')!;
    const keys = app.headers.map((h) => h.key);
    expect(keys).toContain('Content-Security-Policy');
    expect(keys).toContain('X-Content-Type-Options');
    const csp = app.headers.find((h) => h.key === 'Content-Security-Policy')!.value;
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain('connect-src');
    expect(csp).not.toContain("'unsafe-eval'");
  });
  it('オフライン用の仕組みのファイルはブラウザに取っておかせない', () => {
    const sw = config.headers.find((h) => h.source === '/app/sw.js')!;
    expect(sw.headers).toContainEqual({ key: 'Cache-Control', value: 'no-cache' });
  });
});
