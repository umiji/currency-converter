// 起動の処理。オフライン用の仕組みの登録と、新しい版の確かめ（設計書 4.10・9.2 節）。
import { StrictMode, useEffect, useState, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import './ui/tokens.css';
import './ui/app.css';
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

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
