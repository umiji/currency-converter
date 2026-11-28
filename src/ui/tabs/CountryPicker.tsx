// チップのタブで国を選ぶ画面（T-007）。国の名前（表示の言語と英語）とコードで検索でき、現在地の国を先頭に出す。
// チップの目安が無い国も選べるようにし、「目安なし」と示す（行き先が見つからない、を防ぐ）。
import { useMemo, useState, type ReactElement } from 'react';
import { useI18n } from '../../i18n';
import { countryName, currenciesOfCountry, flagEmoji, searchCountries } from '../../core/currencies';
import { Sheet } from '../components/Sheet';

interface CountryPickerProps {
  open: boolean;
  /** 今選んでいる国（印を付ける） */
  current: string;
  /** 現在地の国（先頭に出す） */
  here?: string;
  hasGuide: (country: string) => boolean;
  onPick: (country: string) => void;
  onClose: () => void;
}

export function CountryPicker({ open, current, here, hasGuide, onPick, onClose }: CountryPickerProps): ReactElement {
  const { t, lang } = useI18n();
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchCountries(query, lang), [query, lang]);

  const pick = (c: string): void => {
    setQuery('');
    onPick(c);
  };
  const close = (): void => {
    setQuery('');
    onClose();
  };

  const row = (c: string): ReactElement => (
    <li key={c}>
      <button type="button" className="row row--button country-row" aria-current={c === current ? 'true' : undefined} onClick={() => pick(c)}>
        <span className="flag" aria-hidden>
          {flagEmoji(c)}
        </span>
        <span className="row__main">
          <span className="country-row__name">{countryName(c, lang)}</span>
          <span className="row__name">{hasGuide(c) ? (currenciesOfCountry(c)[0] ?? '') : t('tip.noGuide')}</span>
        </span>
        {c === current && (
          <span className="check" aria-hidden>
            ✓
          </span>
        )}
      </button>
    </li>
  );

  return (
    <Sheet open={open} title={t('tip.selectCountry')} onClose={close}>
      <div className="search">
        <label htmlFor="country-search" className="sr-only">
          {t('tip.searchCountry')}
        </label>
        <input
          id="country-search"
          className="search__input"
          type="search"
          inputMode="search"
          autoComplete="off"
          data-autofocus
          placeholder={t('tip.searchCountry')}
          value={query}
          onChange={(e) => setQuery(e.target.value.slice(0, 40))}
        />
      </div>
      {query === '' && here && (
        <>
          <h3 className="section-title">{t('picker.here')}</h3>
          <ul className="list card">{row(here)}</ul>
        </>
      )}
      <h3 className="section-title">{t('tip.allCountries')}</h3>
      {results.length === 0 ? <p className="note">{t('tip.noneFound')}</p> : <ul className="list card">{results.map(row)}</ul>}
    </Sheet>
  );
}
