// 電卓の式を計算する（R-CALC-01, 01a, 03, 04, R-CONV-09）。
// eval は使わず、自前の構文解析で計算する。数は big.js で扱い、小数の誤差を出さない。
//
// 文法:
//   expr    := term (('+' | '-') term)*
//   term    := factor (('*' | '/') factor)*
//   factor  := ('-' | '+') factor | postfix
//   postfix := primary '%'?
//   primary := number | '(' expr ')'
//
// パーセントは iPhone の標準の電卓と同じ意味にする:
//   足し算・引き算の右側が「数%」だけのとき → 左側の値に対する割合（100 + 10% = 110）
//   それ以外の「数%」→ 100 で割った値（100 × 10% = 10、50% = 0.5）
import Big from 'big.js';

Big.DP = 30;
Big.RM = Big.roundHalfUp;

export type CalcResult = { ok: true; value: Big } | { ok: false; error: 'syntax' | 'divideByZero' | 'tooLong' };

type Token =
  | { t: 'num'; v: string }
  | { t: 'op'; v: '+' | '-' | '*' | '/' }
  | { t: 'lp' }
  | { t: 'rp' }
  | { t: 'pct' };

const MAX_LENGTH = 200;
const MAX_DEPTH = 50;

class CalcError extends Error {
  constructor(readonly kind: 'syntax' | 'divideByZero') {
    super(kind);
  }
}

/** 表示用の記号（× ÷ − ，）も受け付ける。小数点は '.' に正規化してから渡す */
export function tokenize(src: string): Token[] {
  const s = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-').replace(/\s+/g, '');
  const tokens: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (/[0-9.]/.test(c)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j]!)) j++;
      const num = s.slice(i, j);
      if ((num.match(/\./g) ?? []).length > 1 || num === '.') throw new CalcError('syntax');
      tokens.push({ t: 'num', v: num.startsWith('.') ? '0' + num : num.endsWith('.') ? num + '0' : num });
      i = j;
    } else if (c === '+' || c === '-' || c === '*' || c === '/') {
      tokens.push({ t: 'op', v: c });
      i++;
    } else if (c === '(') {
      tokens.push({ t: 'lp' });
      i++;
    } else if (c === ')') {
      tokens.push({ t: 'rp' });
      i++;
    } else if (c === '%') {
      tokens.push({ t: 'pct' });
      i++;
    } else {
      throw new CalcError('syntax');
    }
  }
  return tokens;
}

/** 項の値と、「数% だけでできた項か」を返す */
interface TermValue {
  value: Big;
  /** この項が「x%」だけでできていれば、その x（100 で割る前の値） */
  bare?: Big;
}

class Parser {
  private pos = 0;
  private depth = 0;
  constructor(private readonly tokens: Token[]) {}

  parse(): Big {
    const v = this.expr();
    if (this.pos !== this.tokens.length) throw new CalcError('syntax');
    return v;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private expr(): Big {
    let left = this.term().value;
    for (;;) {
      const tk = this.peek();
      if (tk?.t !== 'op' || (tk.v !== '+' && tk.v !== '-')) return left;
      this.pos++;
      const right = this.term();
      const amount = right.bare !== undefined ? left.times(right.bare).div(100) : right.value;
      left = tk.v === '+' ? left.plus(amount) : left.minus(amount);
    }
  }

  private term(): TermValue {
    let first = this.factor();
    let result: TermValue = first;
    for (;;) {
      const tk = this.peek();
      if (tk?.t !== 'op' || (tk.v !== '*' && tk.v !== '/')) return result;
      this.pos++;
      const right = this.factor().value;
      if (tk.v === '/') {
        if (right.eq(0)) throw new CalcError('divideByZero');
        result = { value: result.value.div(right) };
      } else {
        result = { value: result.value.times(right) };
      }
      first = result;
    }
  }

  private factor(): TermValue {
    const tk = this.peek();
    if (tk?.t === 'op' && (tk.v === '-' || tk.v === '+')) {
      this.pos++;
      const inner = this.factor();
      if (tk.v === '+') return inner;
      return { value: inner.value.neg(), bare: inner.bare?.neg() };
    }
    return this.postfix();
  }

  private postfix(): TermValue {
    const v = this.primary();
    if (this.peek()?.t === 'pct') {
      this.pos++;
      return { value: v.div(100), bare: v };
    }
    return { value: v };
  }

  private primary(): Big {
    const tk = this.peek();
    if (tk?.t === 'num') {
      this.pos++;
      return new Big(tk.v);
    }
    if (tk?.t === 'lp') {
      this.pos++;
      if (++this.depth > MAX_DEPTH) throw new CalcError('syntax');
      const v = this.expr();
      if (this.peek()?.t !== 'rp') throw new CalcError('syntax');
      this.pos++;
      this.depth--;
      return v;
    }
    throw new CalcError('syntax');
  }
}

export function evaluate(src: string): CalcResult {
  if (src.length > MAX_LENGTH) return { ok: false, error: 'tooLong' };
  try {
    const tokens = tokenize(src);
    if (tokens.length === 0) return { ok: false, error: 'syntax' };
    // 閉じ忘れた括弧は、式の最後で自動で閉じる
    let open = 0;
    for (const tk of tokens) {
      if (tk.t === 'lp') open++;
      else if (tk.t === 'rp') open--;
      if (open < 0) return { ok: false, error: 'syntax' };
    }
    for (let i = 0; i < open; i++) tokens.push({ t: 'rp' });
    return { ok: true, value: new Parser(tokens).parse() };
  } catch (e: unknown) {
    if (e instanceof CalcError) return { ok: false, error: e.kind };
    return { ok: false, error: 'syntax' };
  }
}

/** 式に演算子が含まれるか（単なる数なら false） */
export function isExpression(src: string): boolean {
  return /[+\-*/×÷−%()]/.test(src.replace(/^-/, ''));
}

/** 表示用: 上から 12 桁に丸めた number を返す（-0 は 0 にする） */
export function toDisplayNumber(v: Big): number {
  const n = Number(v.toPrecision(12));
  return n === 0 ? 0 : n;
}
