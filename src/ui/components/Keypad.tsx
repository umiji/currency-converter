// アプリ独自の数字のキーパッド（DD-06）。地域の小数点のキーだけを出し、区切りの記号は打てない。
import type { ReactElement } from 'react';
import { useI18n, type MessageKey } from '../../i18n';
import { decimalSeparator } from '../../core/format';

export type KeypadKey = string; // '0'〜'9'、小数点、'+'、'−'、'×'、'÷'、'%'、'(' 、')'、'⌫'、'C'、'='、'±'

interface KeyDef {
  key: KeypadKey;
  label?: string;
  aria?: MessageKey;
  kind?: 'op' | 'accent';
  wide?: boolean;
}

interface KeypadProps {
  layout: 'converter' | 'calculator';
  onKey: (key: KeypadKey) => void;
}

export function Keypad({ layout, onKey }: KeypadProps): ReactElement {
  const { t, locale } = useI18n();
  const dec = decimalSeparator(locale);
  const digit = (d: string): KeyDef => ({ key: d });
  const op = (key: string, aria: MessageKey): KeyDef => ({ key, aria, kind: 'op' });

  const converter: KeyDef[] = [
    op('C', 'keypad.clear'),
    op('÷', 'keypad.divide'),
    op('×', 'keypad.times'),
    op('⌫', 'keypad.backspace'),
    digit('7'),
    digit('8'),
    digit('9'),
    op('−', 'keypad.minus'),
    digit('4'),
    digit('5'),
    digit('6'),
    op('+', 'keypad.plus'),
    digit('1'),
    digit('2'),
    digit('3'),
    { key: '=', aria: 'keypad.equals', kind: 'accent' },
    { key: '0', wide: true },
    { key: dec, aria: 'keypad.decimal' },
    op('%', 'keypad.percent'),
  ];

  const calculator: KeyDef[] = [
    op('(', 'keypad.openParen'),
    op(')', 'keypad.closeParen'),
    op('%', 'keypad.percent'),
    op('⌫', 'keypad.backspace'),
    { key: 'C', label: 'AC', aria: 'keypad.clear', kind: 'op' },
    op('±', 'keypad.sign'),
    op('÷', 'keypad.divide'),
    op('×', 'keypad.times'),
    digit('7'),
    digit('8'),
    digit('9'),
    op('−', 'keypad.minus'),
    digit('4'),
    digit('5'),
    digit('6'),
    op('+', 'keypad.plus'),
    digit('1'),
    digit('2'),
    digit('3'),
    { key: '=', aria: 'keypad.equals', kind: 'accent' },
    { key: '0', wide: true },
    { key: dec, aria: 'keypad.decimal' },
  ];

  const keys = layout === 'converter' ? converter : calculator;
  const ariaFor = (k: KeyDef): string | undefined => (k.aria ? t(k.aria) : undefined);

  return (
    <div className="keypad" role="group" aria-label="keypad">
      {keys.map((k) => (
        <button
          key={k.key + (k.label ?? '')}
          type="button"
          className={['key', k.kind ? `key--${k.kind}` : '', k.wide ? 'key--wide' : ''].join(' ')}
          aria-label={ariaFor(k)}
          onClick={() => onKey(k.key)}
        >
          {k.label ?? k.key}
        </button>
      ))}
    </div>
  );
}
