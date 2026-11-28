import { describe, expect, it } from 'vitest';
import { evaluate, toDisplayNumber } from '../../src/core/calc/evaluate';

function calc(src: string): number | string {
  const r = evaluate(src);
  return r.ok ? toDisplayNumber(r.value) : r.error;
}

describe('電卓（設計書 9.5 節の表が正）', () => {
  it.each([
    ['2 + 3 × 4', 14],
    ['(2 + 3) × 4', 20],
    ['100 + 10%', 110],
    ['100 − 10%', 90],
    ['100 × 10%', 10],
    ['100 ÷ 10%', 1000],
    ['200 × 15%', 30],
    ['50%', 0.5],
    ['2 × 50 + 10%', 110],
    ['100 + 10% + 10%', 121],
    ['100 + 10% × 2', 100.2],
    ['10% + 100', 100.1],
    ['100 + −10%', 90],
    ['−10%', -0.1],
    ['0.1 + 0.2', 0.3],
    ['1 ÷ 3 × 3', 1],
    ['2 ÷ 3', 0.666666666667],
    ['(2 + 3', 5],
    ['0 × −1', 0],
    ['-(2+3)*2', -10],
    ['.5 + 1', 1.5],
  ])('%s = %s', (src, expected) => {
    expect(calc(src)).toBe(expected);
  });

  it('0 で割ると「計算できない」', () => {
    expect(calc('1 ÷ 0')).toBe('divideByZero');
    expect(calc('0 ÷ 0')).toBe('divideByZero');
    expect(calc('5 ÷ (2 − 2)')).toBe('divideByZero');
  });

  it('書きかけ・不正な式は「計算できない」で、止まらない', () => {
    expect(calc('5 −')).toBe('syntax');
    expect(calc('')).toBe('syntax');
    expect(calc('1..2')).toBe('syntax');
    expect(calc('2)')).toBe('syntax');
    expect(calc('abc')).toBe('syntax');
    expect(calc('1e5')).toBe('syntax');
  });

  it('括弧を深く重ねても止まらない', () => {
    expect(calc('('.repeat(60) + '1')).toBe('syntax');
    expect(calc('('.repeat(10000))).toBe('tooLong');
  });

  it('負の 0 を返さない', () => {
    expect(Object.is(calc('0 × −1'), -0)).toBe(false);
  });
});
