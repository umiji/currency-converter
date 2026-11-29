// 起動の処理。オフライン用の仕組みの登録と、新しい版の確かめ（設計書 4.10・9.2 節）。
import { StrictMode, useEffect, useState, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { polyfillCountryFlagEmojis } from 'country-flag-emoji-polyfill';
import flagFontUrl from 'country-flag-emoji-polyfill/dist/TwemojiCountryFlags.woff2?url';
import './ui/tokens.css';
import './ui/app.css';
// インストールの合図（beforeinstallprompt）は画面ができる前に来ることがあるので、先に受け口を作る（T-009）
import './platform/install';
import { App } from './ui/App';

function Root(): ReactElement {
  const [update, setUpdate] = useState<{ available: boolean; apply: () => void }>({ available: false, apply: () => undefined });

  useEffect(() => {
    if (import.meta.env.DEV || !('serviceWorker' in navigator)) return;
    let registration: ServiceWorkerRegistration | undefined;
    const updateSW = registerSW({
      onNeedRefresh: () => setUpdate({ available: true, apply: () => void updateSW(true) }),
      onRegisteredSW: (_url, reg) => {
        registration = reg;
      },
    });
    // 画面が表に戻るたびに、新しい版があるかを確かめる（iPhone のホーム画面のアプリは開き直されにくいため）
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') void registration?.update().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  return <App onUpdate={update} />;
}

// 国旗の絵文字を描けない環境（Windows の Chromium など）でだけ、国旗のフォントを読み込む（T-008）。
// フォントはアプリに同梱したものを使い、外部の配信網からは読まない（AC-19）。圏外でも出るよう、オフライン用の保存の対象にも含める
polyfillCountryFlagEmojis('Twemoji Country Flags', flagFontUrl);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
