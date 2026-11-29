// 端末の機能の窓口（R-PLAT-02）: クリップボード・購入・広告・ホーム画面から開いたかの判定。
import type { Tier } from '../core/entitlements';

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** 購入の窓口。第 1 段階では、常に無料（R-PRO-01）。Pro を作るときに中身を差し替える */
export async function currentTier(): Promise<Tier> {
  return 'free';
}

/** ホーム画面から開いているか */
export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

export type InstallHint = 'none' | 'ios' | 'android' | 'inApp';

/** ホーム画面への追加の案内の種類（R-OFF-05、設計書 9.2 節、T-009） */
export function installHint(): InstallHint {
  if (isStandalone()) return 'none';
  const ua = navigator.userAgent;
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/.test(ua);
  if (!isIOS && !isAndroid) return 'none';
  if (/FBAN|FBAV|Instagram|Line\/|MicroMessenger|Twitter/i.test(ua)) return 'inApp';
  return isIOS ? 'ios' : 'android';
}
