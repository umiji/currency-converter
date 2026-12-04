// 両替所の比べ方（T-014）。
// 受け取る通貨（to）が同じレートを、両替所や出す通貨をまたいで並べる（例: JPY→VND と USD→VND）。
// 出す通貨が違うレートは、「両替する金額と同じ価値（市場レート）を出した」とみなして比べる。
// こうすると受取額（to）がそのまま比べられ、市場レートとの差の % とも順位が一致する。
import { crossRate, type RateTable } from './rates';
import { isExpired, rateFormResult, type FeeResult } from './fee';
import type { Shop, ShopRate } from '../state/settings';

export interface RateRow {
  shop: Shop;
  rate: ShopRate;
  /** このレートで出す額（rate.from の通貨）。両替する金額と同じ価値 */
  amountIn?: number;
  result?: FeeResult;
}

export interface ShopGroup {
  shop: Shop;
  rows: RateRow[];
  /** この両替所でいちばん多く受け取れる額（比べる順に使う） */
  bestReceived: number;
}

export interface CompareInput {
  from: string;
  to: string;
  /** 両替する金額（from の通貨） */
  give: number | undefined;
  table: RateTable | undefined;
  now: number;
  /** 店頭の値の文字を数にする（地域の書き方に合わせる） */
  parse: (text: string) => number | undefined;
}

/** 1 つのレートの受取額。出す通貨が違えば、両替する金額を市場レートでその通貨に直してから計算する */
export function rateRow(shop: Shop, rate: ShopRate, input: CompareInput): RateRow {
  const { from, to, give, table, parse } = input;
  const v = parse(rate.value);
  if (give === undefined || !table || v === undefined) return { shop, rate };
  const conv = rate.from === from ? 1 : crossRate(table, from, rate.from);
  const ref = crossRate(table, rate.from, to);
  if (conv === undefined || ref === undefined) return { shop, rate };
  const amountIn = give * conv;
  // 「受け取った金額」の形は、実際に出した額に対する値なので、出す通貨が同じときだけ比べられる
  if (rate.form === 'received' && rate.from !== from) return { shop, rate, amountIn };
  return { shop, rate, amountIn, result: rateFormResult(amountIn, ref, rate.form, v) };
}

const byReceived = (a: RateRow, b: RateRow): number => (b.result?.received ?? -Infinity) - (a.result?.received ?? -Infinity);

/**
 * 受け取る通貨が to のレートを、両替所ごとにまとめる。7 日を過ぎたレートは除く（U-14）。
 * 両替所は、いちばん多く受け取れる額の多い順。両替所の中のレートも多い順。まだ計算できないものは後ろに、元の順で。
 */
export function groupByShop(shops: readonly Shop[], input: CompareInput): ShopGroup[] {
  const groups: ShopGroup[] = [];
  for (const shop of shops) {
    const rows = shop.rates.filter((r) => r.to === input.to && !isExpired(r.savedAt, input.now)).map((r) => rateRow(shop, r, input));
    if (rows.length === 0) continue;
    rows.sort(byReceived);
    groups.push({ shop, rows, bestReceived: rows[0]!.result?.received ?? -Infinity });
  }
  return groups.sort((a, b) => b.bestReceived - a.bestReceived);
}
