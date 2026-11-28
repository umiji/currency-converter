// 金額を、地域の書き方と通貨の補助単位の桁数で表示する（R-CONV-03, 03a, R-I18N-03）。
// 桁数の決まりは自前で持たず、ブラウザの Intl.NumberFormat に任せる。
// 数字は 0〜9（latn）に固定する（アラビア文字の数字などは第 1 段階では使わない）。

const cache = new Map<string, Intl.NumberFormat>();

function nf(locale: string, options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = locale + JSON.stringify(options);
  let f = cache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, { numberingSystem: 'latn', signDisplay: 'negative', ...options });
    cache.set(key, f);
  }
  return f;
}

/** その通貨の補助単位の桁数（JPY=0, USD=2, KWD=3） */
export function currencyDigits(currency: string): number {
  return nf('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
}

/** 記号を付けない金額の表示（一覧の右側の数字に使う） */
export function formatAmount(value: number, currency: string, locale: string): string {
  if (!Number.isFinite(value)) return '—';
  const digits = currencyDigits(currency);
  const abs = Math.abs(value);
  const minUnit = 10 ** -digits;
  if (abs > 0 && abs < minUnit) {
    // 最小の単位より小さい額は「0」にせず、上から 3 桁までで出す
    return nf(locale, { maximumSignificantDigits: 3 }).format(value);
  }
  return nf(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

/** 記号付きの金額の表示（結果のカードなどに使う） */
export function formatMoney(value: number, currency: string, locale: string): string {
  if (!Number.isFinite(value)) return '—';
  const digits = currencyDigits(currency);
  const abs = Math.abs(value);
  if (abs > 0 && abs < 10 ** -digits) {
    return nf(locale, { style: 'currency', currency, maximumSignificantDigits: 3 }).format(value);
  }
  return nf(locale, { style: 'currency', currency }).format(value);
}

/** レートの表示（1 A = x B）。有効数字 6 桁まで */
export function formatRate(value: number, locale: string): string {
  if (!Number.isFinite(value)) return '—';
  return nf(locale, { maximumSignificantDigits: 6 }).format(value);
}

export function formatPercent(value: number, locale: string, fractionDigits = 2): string {
  if (!Number.isFinite(value)) return '—';
  return nf(locale, { style: 'percent', minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits }).format(value / 100);
}

/** 地域の小数点の記号（ja → '.', de → ','） */
export function decimalSeparator(locale: string): string {
  return nf(locale, {}).formatToParts(1.1).find((p) => p.type === 'decimal')?.value ?? '.';
}

/** 地域の桁区切りの記号（ja → ',', de → '.', de-CH → '’'） */
export function groupSeparator(locale: string): string {
  return nf(locale, {}).formatToParts(1000000).find((p) => p.type === 'group')?.value ?? ',';
}
