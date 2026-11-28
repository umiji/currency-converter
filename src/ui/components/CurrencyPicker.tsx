// 通貨を選ぶ画面。通貨コード・通貨の名前・国の名前で検索できる（R-CONV-07、設計書 9.4 節）。
import { useMemo, useState, type ReactElement } from 'react';
import { useI18n } from '../../i18n';
import { currenciesOfCountry, currencyName, currencySymbol, searchCurrencies } from '../../core/currencies';
import { Sheet } from './Sheet';

interface CurrencyPickerProps {
  open: boolean;
  title: string;
  onClose: () => void;
  onPick: (code: string) => void;
  /** すでに一覧にある通貨（印を付ける） */
  existing?: readonly string[];
  /** 今いる国（先頭に出す） */
  country?: string;
  recent?: readonly string[];
}

export function CurrencyPicker({ open, title, onClose, onPick, existing = [], country, recent = [] }: CurrencyPickerProps): ReactElement {
  const { t, lang, locale } = useI18n();
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchCurrencies(query, lang), [query, lang]);
  const here = country ? currenciesOfCountry(country) : [];

  const pick = (code: string): void => {
    setQuery('');
    onPick(code);
  };

  const row = (code: string): ReactElement => (
    <li key={code}>
      <button type="button" className="row row--button" onClick={() => pick(code)}>
        <span className="badge" aria-hidden>
          {currencySymbol(code, locale).slice(0, 3)}
        </span>
        <span className="row__main">
          <span className="row__code">{code}</span>
          <span className="row__name">{currencyName(code, lang)}</span>
        </span>
        {existing.includes(code) && <span className="row__name">{t('picker.added')}</span>}
      </button>
    </li>
  );

  return (
    <Sheet open={open} title={title} onClose={onClose}>
      <div className="field" style={{ paddingInline: 0 }}>
        <label htmlFor="currency-search" className="sr-only">
          {t('common.search')}
        </label>
        <input
          id="currency-search"
          className="input"
          type="search"
          inputMode="search"
          autoComplete="off"
          placeholder={t('picker.placeholder')}
          value={query}
          onChange={(e) => setQuery(e.target.value.slice(0, 40))}
        />
      </div>
      {query === '' && here.length > 0 && (
        <>
          <h3 className="section-title">{t('picker.here')}</h3>
          <ul className="list card">{here.map(row)}</ul>
        </>
      )}
      {query === '' && recent.length > 0 && (
        <>
          <h3 className="section-title">{t('picker.recent')}</h3>
          <ul className="list card">{recent.slice(0, 5).map(row)}</ul>
        </>
      )}
      <h3 className="section-title">{t('picker.all')}</h3>
      {results.length === 0 ? <p className="note">{t('picker.none')}</p> : <ul className="list card">{results.map((c) => row(c.code))}</ul>}
    </Sheet>
  );
}
