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

/** 整数の数字の並びに、地域の桁区切りを入れる（インドの 2 桁区切りなども Intl に任せる） */
function groupIntegerDigits(digits: string, locale: string): string {
  if (digits === '') return '';
  return nf(locale, { useGrouping: true, maximumFractionDigits: 0 }).format(BigInt(digits));
}

/**
 * 入力の欄の文字に、桁区切りを入れて見やすくする（T-013）。
 * 数字と地域の小数点だけを残し（区切りは入れ直す）、整数の部分だけを区切る。小数の部分と、打ちかけの小数点はそのまま残す。
 * 何度かけても同じ結果になる（区切り済みの文字を渡してよい）。
 */
export function groupNumberInput(text: string, locale: string): string {
  const dec = decimalSeparator(locale);
  let intPart = '';
  let fracPart: string | undefined;
  for (const ch of text) {
    if (ch >= '0' && ch <= '9') {
      if (fracPart === undefined) intPart += ch;
      else fracPart += ch;
    } else if (ch === dec && fracPart === undefined) {
      fracPart = '';
    }
  }
  // 先頭の余分な 0 は 1 つにする（0.5 の 0 は残す）
  intPart = intPart.replace(/^0+(?=\d)/, '');
  const grouped = groupIntegerDigits(intPart, locale);
  return fracPart === undefined ? grouped : `${grouped}${dec}${fracPart}`;
}

/**
 * キーパッドで作った文字や式（12000×3+1500.5 など）の表示に、桁区切りを入れる（T-013）。
 * 数の整数の部分だけを区切り、演算子・括弧・小数の部分はそのまま。中身の文字（計算に使う値）は変えない。
 */
export function groupExpressionDisplay(text: string, locale: string): string {
  const dec = decimalSeparator(locale);
  const esc = dec.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp(`(\\d+)((?:${esc}\\d*)?)`, 'g'), (_m, int: string, frac: string) => groupIntegerDigits(int, locale) + frac);
}

/** 文字のうち、位置 pos より前にある「数字と小数点」の数（桁区切りを入れ直した後に、入力の位置を戻すのに使う） */
export function countNumberChars(text: string, pos: number, locale: string): number {
  const dec = decimalSeparator(locale);
  let n = 0;
  for (const ch of text.slice(0, pos)) if ((ch >= '0' && ch <= '9') || ch === dec) n += 1;
  return n;
}

/** 「数字と小数点」を count 個数えたところの位置 */
export function positionAfterNumberChars(text: string, count: number, locale: string): number {
  if (count <= 0) return 0;
  const dec = decimalSeparator(locale);
  let n = 0;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if ((ch >= '0' && ch <= '9') || ch === dec) n += 1;
    if (n === count) return i + 1;
  }
  return text.length;
}
