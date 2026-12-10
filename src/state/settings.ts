// 設定と、換算の一覧の状態（設計書 4.7 節）。
import { isSupported } from '../core/currencies';
import { RATE_FORMS, nextLetter, type RateForm } from '../core/fee';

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

/**
 * 両替所の 1 つの通貨の組のレート（T-014）。金額ではなくレートで持ち、金額を変えたら計算し直す（U-12）。
 * 同じ両替所でも、出す通貨ごとに手数料が違うので、組ごとに持つ（例: JPY→VND と USD→VND）。
 */
export interface ShopRate {
  id: string;
  from: string;
  to: string;
  form: RateForm;
  value: string;
  /** 「受け取った金額」の形のときの、支払った額（両替元の通貨。T-017） */
  paid?: string;
  savedAt: number;
}

/** 両替所（U-10、T-014）。名前と、通貨の組ごとのレートをまとめて持つ */
export interface Shop {
  id: string;
  /** 自動で付ける記号（A・B…）。名前が空のときの表示と、丸い印に使う */
  letter: string;
  name: string;
  rates: ShopRate[];
}

/**
 * 両替のタブの状態（T-017）。両替先の通貨と受け取りたい額を決め、持っている通貨ごとに要る額と、両替所の手数料を比べる。
 */
export interface FeeState {
  /** 両替先（受け取りたい通貨） */
  to: string;
  /** 受け取りたい額（両替先の通貨。空なら手数料率だけで比べる） */
  want: string;
  /** 持っている通貨（両替元の候補） */
  holdings: string[];
  shops: Shop[];
}

const RATE_FORM_SET: ReadonlySet<string> = new Set(RATE_FORMS);

function isShopRate(s: unknown): s is ShopRate {
  if (typeof s !== 'object' || s === null) return false;
  const x = s as Record<string, unknown>;
  return (
    typeof x.id === 'string' &&
    typeof x.value === 'string' &&
    typeof x.form === 'string' &&
    RATE_FORM_SET.has(x.form) &&
    typeof x.from === 'string' &&
    isSupported(x.from) &&
    typeof x.to === 'string' &&
    isSupported(x.to) &&
    typeof x.savedAt === 'number' &&
    Number.isFinite(x.savedAt)
  );
}

function cleanRate(r: ShopRate): ShopRate {
  const out: ShopRate = { id: r.id, from: r.from, to: r.to, form: r.form, value: r.value.slice(0, 32), savedAt: r.savedAt };
  if (typeof r.paid === 'string') out.paid = r.paid.slice(0, 32);
  return out;
}

/** 両替所を読む。T-014 より前の形（1 件 = 1 つの組。id・letter・name と、組の項目を同じ階層に持つ）は、組が 1 つの両替所に直す */
function readShop(s: unknown): Shop | undefined {
  if (typeof s !== 'object' || s === null) return undefined;
  const x = s as Record<string, unknown>;
  if (typeof x.id !== 'string' || typeof x.letter !== 'string' || x.letter.length > 2 || typeof x.name !== 'string') return undefined;
  const base = { id: x.id, letter: x.letter, name: x.name.slice(0, 40) };
  if (Array.isArray(x.rates)) {
    const rates = x.rates.filter(isShopRate).map(cleanRate).slice(0, 20);
    return rates.length > 0 ? { ...base, rates } : undefined;
  }
  if (isShopRate(x)) return { ...base, rates: [cleanRate({ ...x, id: `${x.id}r` })] };
  return undefined;
}

/**
 * T-005 より前の形の記録（mode を持つもの）は捨てる。記録は 7 日で消える一時的なものなので、引き継がない。
 * T-017 より前の形（from・give を持つ）は、from を持っている通貨にし、受け取りたい額は空にする（渡す額と受け取る額は向きが違うため）。
 */
export function validateFee(raw: unknown): FeeState | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const r = raw as Record<string, unknown>;
  if (typeof r.to !== 'string' || !isSupported(r.to) || !Array.isArray(r.shops)) return undefined;
  const to = r.to;
  const shops: Shop[] = [];
  for (const raw of r.shops) {
    const shop = readShop(raw);
    if (!shop) continue;
    // 記号は、同じ両替先の画面に並ぶ両替所の中で重ならなければよい（T-017 の後の修正）。
    // 前の形では組ごとに記号を付けていたので、同じ画面で重なることがある。重なったら、その画面で空いている記号に付け直す
    const together = shops.filter((x) => x.rates.some((a) => shop.rates.some((b) => a.to === b.to)));
    if (together.some((x) => x.letter === shop.letter)) shop.letter = nextLetter(together.map((x) => x.letter));
    shops.push(shop);
    if (shops.length >= 100) break;
  }
  const listed = Array.isArray(r.holdings) ? r.holdings : typeof r.from === 'string' ? [r.from] : [];
  // 両替所に入れたレートの両替元も、持っている通貨に含める
  const fromRates = shops.flatMap((x) => x.rates.filter((rate) => rate.to === to).map((rate) => rate.from));
  const holdings = [...new Set([...listed, ...fromRates].filter((c): c is string => typeof c === 'string' && isSupported(c) && c !== to))].slice(0, 20);
  return { to, want: typeof r.want === 'string' ? r.want.slice(0, 32) : '', holdings, shops };
}

