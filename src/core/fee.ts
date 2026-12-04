// 両替所の手数料の計算（R-FEE-01〜07、設計書 4.5 節・9.3 節）。
// 計算は丸めずに行い、表示のときだけ丸める。

export type ShopInputMode = 'perFrom' | 'perTo' | 'received';

export interface FeeResult {
  /** 受け取れる B の額 */
  received: number;
  /** 参考レートで受け取れる B の額 */
  reference: number;
  /** 参考レートとの差額（B）。正なら不利、負なら有利 */
  loss: number;
  /** 手数料の割合（%）。正なら不利、負なら参考レートより良い */
  lossPercent: number;
}

/**
 * a: 出す A の額、refRate: 参考レート（1 A あたり何 B か）、value: 両替所の値（入力の形による）。
 * 金額やレートが 0 以下・数でないときは undefined（画面では「―」）。
 */
export function shopResult(a: number, refRate: number, mode: ShopInputMode, value: number): FeeResult | undefined {
  if (!(a > 0) || !(refRate > 0) || !Number.isFinite(value)) return undefined;
  let received: number;
  switch (mode) {
    case 'perFrom':
      if (!(value > 0)) return undefined;
      received = a * value;
      break;
    case 'perTo':
      if (!(value > 0)) return undefined;
      received = a / value;
      break;
    case 'received':
      if (value < 0) return undefined;
      received = value;
      break;
  }
  return withReference(a * refRate, received);
}

/**
 * カードで払う場合の目安。カードは、参考レートで換算した額に手数料率を上乗せして、自国の通貨で請求されるとみなす。
 * 受取額 = a × r ÷ (1 + 手数料率)。A が自国の通貨のときだけ使う。
 */
export function cardResult(a: number, refRate: number, cardFeePercent: number): FeeResult | undefined {
  if (!(a > 0) || !(refRate > 0) || !(cardFeePercent >= 0) || !Number.isFinite(cardFeePercent)) return undefined;
  return withReference(a * refRate, (a * refRate) / (1 + cardFeePercent / 100));
}

function withReference(reference: number, received: number): FeeResult {
  const loss = reference - received;
  return { received, reference, loss, lossPercent: (loss / reference) * 100 };
}

/**
 * 店頭のレートの表示の形（T-005、docs/exchange-tab-redesign.md 5.2 節）。
 * perFrom: 1 A = v B／perTo: 1 B = v A／per100From: 100 A = v B／per100To: 100 B = v A／received: 受け取った B の額。
 * 韓国の円のように、100 単位で掲示する国があるため 100 単位の形を持つ。
 */
export type RateForm = 'perFrom' | 'perTo' | 'per100From' | 'per100To' | 'received';

export const RATE_FORMS: readonly RateForm[] = ['perTo', 'perFrom', 'per100To', 'per100From', 'received'];

/** 店頭の形の値で、受取額などを出す。100 単位の形は 1 単位の形に直して shopResult に渡す */
export function rateFormResult(a: number, refRate: number, form: RateForm, value: number): FeeResult | undefined {
  switch (form) {
    case 'per100From':
      return shopResult(a, refRate, 'perFrom', value / 100);
    case 'per100To':
      return shopResult(a, refRate, 'perTo', value / 100);
    default:
      return shopResult(a, refRate, form, value);
  }
}

/**
 * 既定の形は、店頭の掲示に多い「1 外貨 = いくら現地の通貨」（T-014）。
 * local（いる国の通貨）が分かれば、それを掲示の通貨とみなす。分からなければ自国通貨を掲示の通貨とみなす（日本で両替する場合）。
 */
export function defaultForm(from: string, to: string, home: string, local?: string): RateForm {
  const board = local && (from === local || to === local) ? local : home;
  return to === board && from !== board ? 'perFrom' : 'perTo';
}

/** 店頭の表で見る欄。掲示の通貨を受け取るなら、出す通貨の「買う」。掲示の通貨を出すなら、受け取る通貨の「売る」 */
export function boardColumn(from: string, to: string, home: string, local?: string): { side: 'buy' | 'sell'; code: string } {
  const board = local && (from === local || to === local) ? local : home;
  return to === board && from !== board ? { side: 'buy', code: from } : { side: 'sell', code: to };
}

/** 形ごとに、値が意味する「1 A あたり何 B か」 */
function impliedRate(form: RateForm, value: number): number | undefined {
  switch (form) {
    case 'perFrom':
      return value;
    case 'perTo':
      return 1 / value;
    case 'per100From':
      return value / 100;
    case 'per100To':
      return 100 / value;
    case 'received':
      return undefined;
  }
}

/**
 * 入れた値が、選んだ形では市場レートから 2 倍以上ずれ、別の形なら 1.5 倍以内に収まるとき、その形を返す。
 * ユーロと米ドルのように 1 に近い組では、逆数も 2 倍以内に収まるので勧めない（黙って間違えるのを防ぐ）。
 */
export function suggestForm(form: RateForm, value: number, refRate: number): RateForm | undefined {
  if (form === 'received' || !(value > 0) || !(refRate > 0)) return undefined;
  const gap = (f: RateForm): number => {
    const r = impliedRate(f, value);
    return r === undefined ? Infinity : Math.max(r / refRate, refRate / r);
  };
  if (gap(form) <= 2) return undefined;
  let best: RateForm | undefined;
  for (const f of RATE_FORMS) if (f !== form && gap(f) < 1.5 && (best === undefined || gap(f) < gap(best))) best = f;
  return best;
}

/** 両替所の記録の保存期間（U-14）。店頭のレートは日々変わるので、旅行の数日間だけ残す */
export const RECORD_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function isExpired(savedAt: number, now: number): boolean {
  return now - savedAt > RECORD_TTL_MS;
}

/** 名前の記号（両替所 A・B…）。使っていない一番前の文字（U-11） */
export function nextLetter(used: readonly string[]): string {
  for (let i = 0; i < 26; i++) {
    const c = String.fromCharCode(65 + i);
    if (!used.includes(c)) return c;
  }
  return String(used.length + 1);
}

export interface Comparison {
  id: string;
  label: string;
  result: FeeResult;
}

/** 受け取れる額の多い順に並べる（R-FEE-06）。元の配列は変えない */
export function sortByReceived(items: readonly Comparison[]): Comparison[] {
  return [...items].sort((x, y) => y.result.received - x.result.received);
}
