// 数を入れる欄（T-013）。打つたびに地域の桁区切り（日本なら 10,000）を入れ、入力の位置は打っていた所に戻す。
// 値は区切り入りの文字のまま親に渡す（読むときは readNumber が区切りを取り除く）。
import { useLayoutEffect, useRef, type InputHTMLAttributes, type ReactElement } from 'react';
import { countNumberChars, groupNumberInput, positionAfterNumberChars } from '../../core/format';

type NativeProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>;

interface NumberInputProps extends NativeProps {
  value: string;
  locale: string;
  onValueChange: (value: string) => void;
  /** 区切りを除いた数字の最大の桁数 */
  maxDigits?: number;
  inputRef?: React.Ref<HTMLInputElement>;
}

export function NumberInput({ value, locale, onValueChange, maxDigits = 15, inputRef, ...rest }: NumberInputProps): ReactElement {
  const own = useRef<HTMLInputElement | null>(null);
  const caret = useRef<number | null>(null);
  const shown = groupNumberInput(value, locale);

  useLayoutEffect(() => {
    const el = own.current;
    if (caret.current === null || !el || document.activeElement !== el) return;
    el.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  return (
    <input
      {...rest}
      ref={(el) => {
        own.current = el;
        if (typeof inputRef === 'function') inputRef(el);
        else if (inputRef) (inputRef as React.MutableRefObject<HTMLInputElement | null>).current = el;
      }}
      type="text"
      inputMode={rest.inputMode ?? 'decimal'}
      autoComplete="off"
      value={shown}
      onChange={(e) => {
        const raw = e.target.value;
        const next = groupNumberInput(raw, locale);
        if ((next.match(/[0-9]/g) ?? []).length > maxDigits) return;
        const at = e.target.selectionStart ?? raw.length;
        caret.current = positionAfterNumberChars(next, countNumberChars(raw, at, locale), locale);
        onValueChange(next);
      }}
    />
  );
}
