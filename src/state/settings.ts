// 設定と、換算の一覧の状態（設計書 4.7 節）。
import { isSupported } from '../core/currencies';

export interface Settings {
  lang: 'auto' | 'ja' | 'en';
  home: string;
  /** カードの手数料率（%） */
  cardFee: number;
  /** 開いたときに現在地から提案する（一度許可されたら true になる。DD-08） */
  locationOnOpen: boolean;
  /** 提案を断った国（別の国に移るまで尋ねない。R-LOC-08） */
  declinedCountry?: string;
  /** 最後に判定した国 */
  lastCountry?: string;
  /** ホーム画面への追加の案内を閉じた時刻 */
  installDismissedAt?: number;
}

export function defaultSettings(home: string): Settings {
  return { lang: 'auto', home, cardFee: 2.5, locationOnOpen: false };
}

export function validateSettings(raw: unknown): Settings | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  if (r.lang !== 'auto' && r.lang !== 'ja' && r.lang !== 'en') return undefined;
  if (typeof r.home !== 'string' || !isSupported(r.home)) return undefined;
  if (typeof r.cardFee !== 'number' || !(r.cardFee >= 0) || r.cardFee > 100) return undefined;
  if (typeof r.locationOnOpen !== 'boolean') return undefined;
  const opt = (x: unknown): string | undefined => (typeof x === 'string' && /^[A-Z]{2}$/.test(x) ? x : undefined);
  return {
    lang: r.lang,
    home: r.home,
    cardFee: r.cardFee,
    locationOnOpen: r.locationOnOpen,
    declinedCountry: opt(r.declinedCountry),
    lastCountry: opt(r.lastCountry),
    installDismissedAt: typeof r.installDismissedAt === 'number' ? r.installDismissedAt : undefined,
  };
}

export interface ConverterState {
  codes: string[];
  active: string;
  /** 入力中の通貨の金額 */
  amount: number;
}

export function validateConverter(raw: unknown): ConverterState | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.codes)) return undefined;
  const codes = [...new Set(r.codes.filter((c): c is string => typeof c === 'string' && isSupported(c)))];
  if (codes.length === 0) return undefined;
  const active = typeof r.active === 'string' && codes.includes(r.active) ? r.active : codes[0]!;
  const amount = typeof r.amount === 'number' && Number.isFinite(r.amount) && r.amount >= 0 ? r.amount : 0;
  return { codes, active, amount };
}

export interface ShopEntry {
  id: string;
  name: string;
  mode: 'perFrom' | 'perTo' | 'received';
  value: string;
}

export interface FeeState {
  from: string;
  to: string;
  give: string;
  shops: ShopEntry[];
}

export function validateFee(raw: unknown): FeeState | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.from !== 'string' || !isSupported(r.from) || typeof r.to !== 'string' || !isSupported(r.to)) return undefined;
  if (typeof r.give !== 'string' || !Array.isArray(r.shops)) return undefined;
  const shops = r.shops
    .filter((s): s is ShopEntry => {
      if (typeof s !== 'object' || s === null) return false;
      const x = s as Record<string, unknown>;
      return typeof x.id === 'string' && typeof x.name === 'string' && typeof x.value === 'string' && (x.mode === 'perFrom' || x.mode === 'perTo' || x.mode === 'received');
    })
    .slice(0, 20);
  return { from: r.from, to: r.to, give: r.give.slice(0, 32), shops };
}
