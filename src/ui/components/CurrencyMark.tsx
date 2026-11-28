// 通貨の印（T-008）。国が 1 つに決まる通貨は国旗、決まらない通貨（XCD など）は通貨の記号を出す。
// 国旗は絵文字で出す。絵文字の国旗を描けない環境（Windows の Chromium など）では、main.tsx で読み込む国旗のフォントが描く。
import type { ReactElement } from 'react';
import { currencyFlagCountry, currencySymbol, flagEmoji } from '../../core/currencies';

interface CurrencyMarkProps {
  code: string;
  locale: string;
  className: string;
}

export function CurrencyMark({ code, locale, className }: CurrencyMarkProps): ReactElement {
  const country = currencyFlagCountry(code);
  if (country) {
    return (
      <span className={`${className} mark--flag`} aria-hidden>
        {flagEmoji(country)}
      </span>
    );
  }
  return (
    <span className={className} aria-hidden>
      {currencySymbol(code, locale).slice(0, 3)}
    </span>
  );
}
