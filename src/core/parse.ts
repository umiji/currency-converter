// 入力の文字を数として読む（R-CONV-05, R-I18N-04）。
// キーパッドからの入力は、地域の小数点の記号だけを使い、区切りの記号は入らない。
// 貼り付けは、区切りと小数点が一意に読めるときだけ受け付ける。
import { decimalSeparator, groupSeparator } from './format';

export const MAX_DIGITS = 15;

/** 0〜9 の数字の数を数える */
function countDigits(s: string): number {
  return (s.match(/[0-9]/g) ?? []).length;
}

/**
 * キーパッドで作った文字（数字と、地域の小数点 1 つだけ）を数にする。
 * 読めない・桁が多すぎるときは undefined。
 */
export function parseKeypadNumber(text: string, locale: string): number | undefined {
  const dec = decimalSeparator(locale);
  if (text === '' || text === dec) return undefined;
  const pattern = new RegExp(`^-?[0-9]*(${escapeRe(dec)}[0-9]*)?$`);
  if (!pattern.test(text)) return undefined;
  if (countDigits(text) > MAX_DIGITS) return undefined;
  const n = Number(text.replace(dec, '.'));
  return Number.isFinite(n) ? n : undefined;
}

/**
 * 貼り付けた文字を数にする。通貨の記号や空白は取り除く。
 * 地域の区切りと小数点の決まりで一意に読めないときは undefined（直前の値を保つため）。
 */
export function parsePastedNumber(raw: string, locale: string): number | undefined {
  const dec = decimalSeparator(locale);
  const group = groupSeparator(locale);
  let s = toAsciiDigits(raw.normalize('NFKC'), dec, group).replace(/[\s  ]/g, '');
  // 数字と数字の間に文字がある（1e5、0x10 など）なら読まない。前後の通貨の記号・コードだけを除く
  if (/[0-9][^0-9.,'’\-]+[0-9]/.test(s)) return undefined;
  s = s.replace(/[^0-9.,'’\-]/g, '');
  if (s === '' || countDigits(s) === 0) return undefined;
  if (countDigits(s) > MAX_DIGITS) return undefined;

  const others = ['.', ',', "'", '’'].filter((c) => c !== dec && c !== group);
  if (others.some((c) => s.includes(c))) return undefined; // 地域の決まりに無い記号が混ざっている

  const decCount = s.split(dec).length - 1;
  if (decCount > 1) return undefined;
  const [intPart = '', fracPart] = s.split(dec);
  if (fracPart !== undefined && fracPart.includes(group)) return undefined;
  if (intPart.includes(group)) {
    // 区切りは 3 桁ごと（インドの 2 桁区切りも許す）でなければ読めない
    const groups = intPart.replace(/^-/, '').split(group);
    const [head = '', ...rest] = groups;
    if (head.length === 0 || head.length > 3) return undefined;
    const last = rest[rest.length - 1];
    if (last === undefined || last.length !== 3) return undefined;
    if (!rest.slice(0, -1).every((g) => g.length === 2 || g.length === 3)) return undefined;
  }
  const normalized = intPart.split(group).join('') + (fracPart !== undefined ? '.' + fracPart : '');
  if (!/^-?[0-9]*\.?[0-9]*$/.test(normalized) || normalized === '.' || normalized === '-') return undefined;
  const n = Number(normalized);
  return Number.isFinite(n) ? n : undefined;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** アラビア文字の数字（٠-٩、۰-۹）と、アラビア文字の小数点・区切り（٫ ٬）を、地域の記号に揃える */
function toAsciiDigits(s: string, dec: string, group: string): string {
  return s
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, dec)
    .replace(/٬/g, group);
}
