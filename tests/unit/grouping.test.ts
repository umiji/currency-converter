// 入力の欄・キーパッドの表示の桁区切り（T-013）
import { describe, expect, it } from 'vitest';
import { countNumberChars, groupExpressionDisplay, groupNumberInput, positionAfterNumberChars } from '../../src/core/format';
import { parsePastedNumber, parseKeypadNumber } from '../../src/core/parse';

describe('入力の欄の桁区切り', () => {
  it.each([
    ['1234567', 'ja-JP', '1,234,567'],
    ['1,234,567', 'ja-JP', '1,234,567'], // 区切り済みでも同じ
    ['1234.5', 'ja-JP', '1,234.5'],
    ['1234.', 'ja-JP', '1,234.'], // 打ちかけの小数点は残す
    ['0.0071', 'ja-JP', '0.0071'],
    ['.5', 'ja-JP', '.5'],
    ['007', 'ja-JP', '7'],
    ['¥10,000', 'ja-JP', '10,000'], // 貼り付けた記号は除く
    ['', 'ja-JP', ''],
    ['1234567,5', 'de-DE', '1.234.567,5'],
    ['1234567', 'en-IN', '12,34,567'],
  ])('%s（%s）→ %s', (raw, locale, expected) => {
    expect(groupNumberInput(raw, locale)).toBe(expected);
  });

  it('区切りを入れた文字も、同じ数として読める', () => {
    for (const [raw, locale, n] of [
      ['1234567.25', 'ja-JP', 1234567.25],
      ['1234567,25', 'de-DE', 1234567.25],
      ['1234.', 'ja-JP', 1234],
    ] as const) {
      const shown = groupNumberInput(raw, locale);
      expect(parseKeypadNumber(shown, locale) ?? parsePastedNumber(shown, locale)).toBe(n);
    }
  });
});

describe('キーパッドの表示の桁区切り', () => {
  it.each([
    ['12000', 'ja-JP', '12,000'],
    ['12000×3+1500.5', 'ja-JP', '12,000×3+1,500.5'],
    ['(2+3)×4', 'ja-JP', '(2+3)×4'],
    ['0.12345', 'ja-JP', '0.12345'], // 小数の部分は区切らない
    ['1500,5', 'de-DE', '1.500,5'],
  ])('%s（%s）→ %s', (raw, locale, expected) => {
    expect(groupExpressionDisplay(raw, locale)).toBe(expected);
  });
});

describe('区切りを入れ直した後の入力の位置', () => {
  it('打った数字の後ろに戻る', () => {
    // 「1,000」の末尾に 0 を打つと「1,0000」→「10,000」。位置は末尾
    const raw = '1,0000';
    const next = groupNumberInput(raw, 'ja-JP');
    expect(positionAfterNumberChars(next, countNumberChars(raw, raw.length, 'ja-JP'), 'ja-JP')).toBe(next.length);
    // 「1,000」の先頭の 1 の後ろに 5 を打つと「15,000」。位置は 5 の後ろ（2）
    const raw2 = '15,000';
    expect(positionAfterNumberChars(groupNumberInput(raw2, 'ja-JP'), countNumberChars(raw2, 2, 'ja-JP'), 'ja-JP')).toBe(2);
  });
});
