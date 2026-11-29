import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

// アプリの置き場所。スマホのアプリにするときは './' にする（設計書 9.1 節）
const base = process.env.APP_BASE ?? '/app/';

export default defineConfig({
  base,
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  build: { outDir: base === '/app/' ? 'dist/app' : 'dist', emptyOutDir: true, sourcemap: false },
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['apple-touch-icon.png', 'icon-192.png'],
      manifest: {
        name: 'Travel FX',
        short_name: 'Travel FX',
        description: 'Ad-free currency converter for travelers',
        id: base,
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#f2f2f7',
        theme_color: '#0062cc',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // 自分自身を書いておくと、Android の Chrome で「もう入っているか」を確かめられる（T-009。getInstalledRelatedApps）
        related_applications: [{ platform: 'webapp', url: `${base}manifest.webmanifest` }],
      },
      workbox: {
        // アプリの本体のファイルを全部取っておく（位置の判定の部品も含む）
        globPatterns: ['**/*.{js,css,html,png,svg,webmanifest,woff2}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        navigateFallback: `${base}index.html`,
        navigateFallbackDenylist: [/^\/api\//],
        // /api/ と外部の取得先は、実行時に取っておかない（アプリ自身が IndexedDB に保存する）
        runtimeCaching: [],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
});
