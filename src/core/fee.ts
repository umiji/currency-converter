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
 * 入力の向きの取り違えの疑い。入れた値より、その逆数のほうが参考の値に近ければ true。
 * mode が perFrom なら参考の値は refRate、perTo なら 1 / refRate。
 */
export function looksInverted(mode: ShopInputMode, value: number, refRate: number): boolean {
  if (mode === 'received' || !(value > 0) || !(refRate > 0)) return false;
  const expected = mode === 'perFrom' ? refRate : 1 / refRate;
  const ratio = (x: number): number => Math.max(x, expected) / Math.min(x, expected);
  return ratio(value) > 2 && ratio(1 / value) < ratio(value);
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
