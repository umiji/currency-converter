import { describe, expect, it } from 'vitest';
import { currencyDigits, formatAmount, formatPercent } from '../../src/core/format';
import { parseKeypadNumber, parsePastedNumber } from '../../src/core/parse';
import { convert } from '../../src/core/rates';

// 仮のレート（1 米ドルあたり）
const R = { USD: 1, JPY: 150, EUR: 0.9, THB: 35, KWD: 0.307, VND: 25400 };

describe('金額の表示（R-CONV-03, 03a）', () => {
  it('日本円・米ドル・クウェート・ディナールの桁数', () => {
    expect(currencyDigits('JPY')).toBe(0);
    expect(currencyDigits('USD')).toBe(2);
    expect(currencyDigits('KWD')).toBe(3);
  });

  it('AC-01: 10000 円の換算', () => {
    expect(formatAmount(convert(R, 10000, 'JPY', 'USD')!, 'USD', 'en-US')).toBe('66.67');
    expect(formatAmount(convert(R, 10000, 'JPY', 'EUR')!, 'EUR', 'en-US')).toBe('60.00');
    expect(formatAmount(convert(R, 10000, 'JPY', 'THB')!, 'THB', 'en-US')).toBe('2,333.33');
    expect(formatAmount(10000, 'JPY', 'en-US')).toBe('10,000');
  });

  it('AC-02: クウェート・ディナールとベトナム・ドン', () => {
    expect(formatAmount(convert(R, 1, 'KWD', 'JPY')!, 'JPY', 'en-US')).toBe('489');
    expect(formatAmount(convert(R, 1, 'KWD', 'USD')!, 'USD', 'en-US')).toBe('3.26');
    expect(formatAmount(1, 'KWD', 'en-US')).toBe('1.000');
    expect(formatAmount(convert(R, 1, 'JPY', 'KWD')!, 'KWD', 'en-US')).toBe('0.002');
  });

  it('AC-15b: 最小の単位より小さい額は上から 3 桁', () => {
    expect(formatAmount(convert(R, 1, 'VND', 'JPY')!, 'JPY', 'en-US')).toBe('0.00591');
    expect(formatAmount(convert(R, 0.001, 'JPY', 'KWD')!, 'KWD', 'en-US')).toBe('0.00000205');
  });

  it('大きな額は指数の表示にならない', () => {
    expect(formatAmount(convert(R, 999999999999999, 'VND', 'JPY')!, 'JPY', 'en-US')).toBe('5,905,511,811,024');
    expect(formatAmount(convert(R, 999999999999999, 'KWD', 'VND')!, 'VND', 'en-US')).not.toMatch(/e/i);
  });

  it('0 は 0、負の 0 は出さない', () => {
    expect(formatAmount(0, 'JPY', 'en-US')).toBe('0');
    expect(formatAmount(-0.001, 'USD', 'en-US')).toBe('-0.001');
    expect(formatAmount(-0.004, 'JPY', 'en-US')).toBe('-0.004');
    expect(formatPercent(-0.001, 'en-US')).toBe('0.00%');
  });

  it('AC-13: ドイツの書き方', () => {
    expect(formatAmount(1234.5, 'EUR', 'de-DE')).toBe('1.234,50');
  });

  it('アラビア語の地域でも 0〜9 で出す', () => {
    expect(formatAmount(123.45, 'USD', 'ar-EG')).toMatch(/^[0-9.,‏؜]+$/);
  });
});

describe('キーパッドの入力（R-CONV-05, R-I18N-04）', () => {
  it('地域の小数点で読む', () => {
    expect(parseKeypadNumber('1,5', 'de-DE')).toBe(1.5);
    expect(parseKeypadNumber('1.5', 'en-US')).toBe(1.5);
    expect(parseKeypadNumber('5,', 'de-DE')).toBe(5);
    expect(parseKeypadNumber('.5', 'en-US')).toBe(0.5);
  });

  it('区切りや別の記号は受け付けない', () => {
    expect(parseKeypadNumber('1.5', 'de-DE')).toBeUndefined();
    expect(parseKeypadNumber('1,5', 'en-US')).toBeUndefined();
    expect(parseKeypadNumber('', 'en-US')).toBeUndefined();
  });

  it('15 桁まで', () => {
    expect(parseKeypadNumber('123456789012345', 'en-US')).toBe(123456789012345);
    expect(parseKeypadNumber('1234567890123456', 'en-US')).toBeUndefined();
  });
});

describe('貼り付けた値（設計書 9.3 節）', () => {
  it.each([
    ['1,5', 'de-DE', 1.5],
    ['1.500', 'de-DE', 1500],
    ['1.500,25', 'de-DE', 1500.25],
    ['1,500', 'en-US', 1500],
    ['.5', 'en-US', 0.5],
    ['1 500,5', 'fr-FR', 1500.5],
    ['1’500.50', 'de-CH', 1500.5],
    ['1,00,000', 'hi-IN', 100000],
    ['١٢٣٫٤٥', 'ar-EG', 123.45],
    ['１２３', 'ja-JP', 123],
    ['$1,234.56', 'en-US', 1234.56],
    ['¥ 10,000', 'ja-JP', 10000],
  ])('%s（%s）→ %s', (raw, locale, expected) => {
    expect(parsePastedNumber(raw, locale)).toBe(expected);
  });

  it.each([
    ['1.5', 'de-DE'],
    ['1,5', 'en-US'],
    ['1e5', 'en-US'],
    ['Infinity', 'en-US'],
    ['0x10', 'en-US'],
    ['abc', 'en-US'],
    ['1,2,3', 'en-US'],
    ['1234567890123456', 'en-US'],
  ])('%s（%s）は受け付けない', (raw, locale) => {
    expect(parsePastedNumber(raw, locale)).toBeUndefined();
  });
});
