// アプリのインストールの窓口（T-009）。
// Android の Chrome などは、インストールできる条件がそろうと beforeinstallprompt を送ってくる。
// この合図は画面ができる前に来ることがあるので、main.tsx で最初に読み込み、受け取ったものを取っておく。
import { useEffect, useState } from 'react';

/** beforeinstallprompt の中身（標準の型に無いので、使う分だけ書く） */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface InstallState {
  /** ブラウザーのインストールの小窓を出せる */
  canPrompt: boolean;
  /** このブラウザーでインストールが済んだ（appinstalled を受け取った、または入っていると分かった） */
  installed: boolean;
}

let deferred: InstallPromptEvent | undefined;
let installed = false;
const listeners = new Set<() => void>();
const notify = (): void => listeners.forEach((f) => f());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    // ブラウザー任せの小さな案内は出さず、アプリのバーから出す
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = undefined;
    installed = true;
    notify();
  });
  // すでにインストール済みかを確かめる（Android の Chrome。manifest の related_applications に自分を書いてある）
  const nav = navigator as Navigator & { getInstalledRelatedApps?: () => Promise<unknown[]> };
  void nav
    .getInstalledRelatedApps?.()
    .then((apps) => {
      if (apps.length > 0) {
        installed = true;
        notify();
      }
    })
    .catch(() => undefined);
}

function snapshot(): InstallState {
  return { canPrompt: deferred !== undefined, installed };
}

/** ブラウザーのインストールの小窓を出す。出せなければ 'unavailable' */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const e = deferred;
  if (!e) return 'unavailable';
  // 合図は 1 回しか使えない
  deferred = undefined;
  notify();
  try {
    await e.prompt();
    const { outcome } = await e.userChoice;
    return outcome;
  } catch {
    return 'unavailable';
  }
}

export function useInstallState(): InstallState {
  const [state, setState] = useState(snapshot);
  useEffect(() => {
    const update = (): void => setState(snapshot());
    listeners.add(update);
    update();
    return () => {
      listeners.delete(update);
    };
  }, []);
  return state;
}
