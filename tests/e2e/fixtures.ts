import { test as base, expect, type BrowserContext } from '@playwright/test';
import { readFileSync } from 'node:fs';

const currencies = JSON.parse(readFileSync(new URL('../../src/data/currencies.json', import.meta.url), 'utf8')) as { code: string }[];

export const RATES: Record<string, number> = Object.fromEntries(currencies.map((c) => [c.code, 2]));
Object.assign(RATES, { USD: 1, JPY: 150, EUR: 0.9, THB: 35, KWD: 0.307, VND: 25400, ISK: 138 });

export interface MockOptions {
  /** サーバーが取った時刻（ミリ秒前） */
  fetchedAgoMs?: number;
  /** /api/rates を失敗させる */
  ratesFail?: boolean;
  /** /api/rates への通信そのものを失敗させる（圏外と同じ） */
  ratesUnreachable?: boolean;
  /** インストールの案内を出す。既定では、ホーム画面から開いた扱いにして出さない（案内が操作を塞がないように） */
  installHints?: boolean;
}

export async function mockNetwork(context: BrowserContext, opts: MockOptions = {}): Promise<void> {
  if (!opts.installHints) {
    await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true }));
  }
  await context.route('**/api/rates', async (route) => {
    if (opts.ratesUnreachable) return route.abort('internetdisconnected');
    if (opts.ratesFail) return route.fulfill({ status: 502, body: '{}' });
    const now = Date.now();
    const fetchedAt = now - (opts.fetchedAgoMs ?? 0);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ v: 1, base: 'USD', source: 'oxr', dataAt: fetchedAt - 600_000, fetchedAt, replaced: [], unverified: [], rates: RATES }),
    });
  });
  await context.route('https://api.frankfurter.dev/**', async (route) => {
    const url = new URL(route.request().url());
    const b = url.searchParams.get('base') ?? 'EUR';
    const q = url.searchParams.get('quotes') ?? 'USD';
    const rows = [];
    const start = Date.parse(url.searchParams.get('from') ?? '2021-11-28');
    for (let i = 0; i < 1826; i += 1) {
      const d = new Date(start + i * 86400e3).toISOString().slice(0, 10);
      rows.push({ date: d, base: b, quote: q, rate: 100 + 50 * Math.sin(i / 90) });
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(rows) });
  });
}

export const test = base.extend<{ mocked: void }>({
  mocked: [
    async ({ context }, use) => {
      await mockNetwork(context);
      await use();
    },
    { auto: false },
  ],
});

export { expect };

/** キーパッドのキーを順に押す */
export async function press(page: import('@playwright/test').Page, keys: string[]): Promise<void> {
  const pad = page.getByRole('group', { name: 'keypad' });
  for (const k of keys) await pad.getByRole('button', { name: k, exact: true }).click();
}

/** 「その他」のサイドバーに並ぶ機能（T-010） */
const MORE_PAGES = new Set(['電卓', '海外キャッシング', 'Calculator', 'ATM cash advance']);

/** 下のタブ、または「その他」のサイドバーから機能を開く */
export async function openTab(page: import('@playwright/test').Page, name: string): Promise<void> {
  const nav = page.getByRole('navigation');
  if (!MORE_PAGES.has(name)) {
    await nav.getByRole('button', { name, exact: true }).click();
    return;
  }
  await nav.getByRole('button', { name: /^(その他|More)$/ }).click();
  const drawer = page.getByRole('dialog', { name: /^(その他|More)$/ });
  await drawer.getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await expect(drawer).toBeHidden();
}
