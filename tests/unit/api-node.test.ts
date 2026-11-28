// 本番の Vercel は api/ の TypeScript を 1 ファイルずつ JavaScript に直し、Node.js の ESM として読み込む。
// 同じ形に直して読み込み、起動できることを確かめる（T-004: 拡張子の無い読み込みで本番の処理が起動できなかった）。
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');
const out = mkdtempSync(join(tmpdir(), 'api-node-'));
afterAll(() => rmSync(out, { recursive: true, force: true }));

describe('api/rates を Node.js の ESM として起動できる', () => {
  it('JavaScript に直して読み込み、OPTIONS に 204 を返す', async () => {
    const tsc = join(root, 'node_modules', 'typescript', 'bin', 'tsc');
    execFileSync(process.execPath, [tsc, '-p', join(root, 'tsconfig.api.json'), '--noEmit', 'false', '--outDir', out, '--rootDir', root], { stdio: 'pipe' });
    writeFileSync(join(out, 'package.json'), '{"type":"module"}');
    const script = `const m = await import(${JSON.stringify(pathToFileURL(join(out, 'api', 'rates.js')).href)});
const r = await m.OPTIONS(new Request('https://example.test/api/rates', { method: 'OPTIONS' }));
console.log(r.status);`;
    const status = execFileSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' }).trim();
    expect(status).toBe('204');
  }, 120_000);
});
