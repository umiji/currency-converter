// 両替の比べ方（T-017。T-014 の shopCompare を置き換え）。
// 「両替先の通貨で受け取りたい額」を決め、両替所のレートごとに、市場レートで替えた場合より余分に払う分を「手数料」とする。
// 手数料は両替先の通貨で表す（例: 50,000 円を受け取るのに ¥601 余分にかかる）。両替元が違っても同じ物差しで比べられる。
//   手数料率 = 市場レート ÷ 店頭のレート − 1（受け取りたい額が無くても出せる）
//   手数料（両替先の通貨）= 受け取りたい額 × 手数料率
// 手数料率がマイナスなら、市場レートより有利（「手数料なし・○○ おトク」）。
import { crossRate, type RateTable } from './rates';
import { isExpired, type RateForm } from './fee';
import type { Shop, ShopRate } from '../state/settings';

/** 店頭の値から、1 両替元あたり何両替先かを出す。受け取った金額の形は、支払った額（paid）で割る */
export function impliedRate(form: RateForm, value: number, paid?: number): number | undefined {
  if (!Number.isFinite(value)) return undefined;
  switch (form) {
    case 'perFrom':
      return value > 0 ? value : undefined;
    case 'perTo':
      return value > 0 ? 1 / value : undefined;
    case 'per100From':
      return value > 0 ? value / 100 : undefined;
    case 'per100To':
      return value > 0 ? 100 / value : undefined;
    case 'received':
      return value > 0 && paid !== undefined && paid > 0 ? value / paid : undefined;
  }
}

export interface FeeQuote {
  /** 手数料率（%）。マイナスなら市場レートより有利 */
  feePercent: number;
  /** 受け取りたい額を受け取るのに払う額（両替元の通貨） */
  pay?: number;
  /** 市場レートなら払う額（両替元の通貨） */
  marketPay?: number;
  /** 手数料（両替先の通貨）。マイナスなら有利な分 */
  fee?: number;
}

/** rate・ref は 1 両替元あたり何両替先か。want は受け取りたい額（両替先の通貨） */
export function quoteFor(rate: number, ref: number, want: number | undefined): FeeQuote | undefined {
  if (!(rate > 0) || !(ref > 0)) return undefined;
  const ratio = ref / rate - 1;
  const quote: FeeQuote = { feePercent: ratio * 100 };
  if (want !== undefined && want > 0) {
    quote.pay = want / rate;
    quote.marketPay = want / ref;
    quote.fee = want * ratio;
  }
  return quote;
}

/** カード支払い。市場レートに手数料率を上乗せして自国通貨で払うとみなす */
export function cardQuote(cardFeePercent: number, want: number | undefined): FeeQuote | undefined {
  if (!(cardFeePercent >= 0) || !Number.isFinite(cardFeePercent)) return undefined;
  const quote: FeeQuote = { feePercent: cardFeePercent };
  if (want !== undefined && want > 0) quote.fee = (want * cardFeePercent) / 100;
  return quote;
}

export interface RateRow {
  shop: Shop;
  rate: ShopRate;
  /** 1 両替元あたり何両替先か（店頭の値から） */
  implied?: number;
  quote?: FeeQuote;
}

export interface ShopGroup {
  shop: Shop;
  rows: RateRow[];
  /** この両替所でいちばん小さい手数料率（比べる順に使う） */
  bestFee: number;
}

export interface CompareInput {
  to: string;
  /** 受け取りたい額（両替先の通貨） */
  want: number | undefined;
  table: RateTable | undefined;
  now: number;
  /** 店頭の値の文字を数にする（地域の書き方に合わせる） */
  parse: (text: string) => number | undefined;
}

export function rateRow(shop: Shop, rate: ShopRate, input: CompareInput): RateRow {
  const v = input.parse(rate.value);
  const paid = rate.paid !== undefined ? input.parse(rate.paid) : undefined;
  const implied = v === undefined ? undefined : impliedRate(rate.form, v, paid);
  const ref = input.table ? crossRate(input.table, rate.from, input.to) : undefined;
  if (implied === undefined || ref === undefined) return { shop, rate, implied };
  return { shop, rate, implied, quote: quoteFor(implied, ref, input.want) };
}

const byFee = (a: RateRow, b: RateRow): number => (a.quote?.feePercent ?? Infinity) - (b.quote?.feePercent ?? Infinity);

/**
 * 両替先が to のレートを、両替所ごとにまとめる。7 日を過ぎたレートは除く（U-14）。
 * 両替所は、いちばん小さい手数料率の順。両替所の中のレートも手数料率の小さい順。計算できないものは後ろに、元の順で。
 */
export function groupByShop(shops: readonly Shop[], input: CompareInput): ShopGroup[] {
  const groups: ShopGroup[] = [];
  for (const shop of shops) {
    const rows = shop.rates.filter((r) => r.to === input.to && !isExpired(r.savedAt, input.now)).map((r) => rateRow(shop, r, input));
    if (rows.length === 0) continue;
    rows.sort(byFee);
    groups.push({ shop, rows, bestFee: rows[0]!.quote?.feePercent ?? Infinity });
  }
  return groups.sort((a, b) => a.bestFee - b.bestFee);
}
