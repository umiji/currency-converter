// 加えられる通貨・国から通貨・自国の通貨の推定（R-CONV-00, 00a, 07, R-I18N-05, R-LOC-01）。
import currenciesData from '../data/currencies.json' with { type: 'json' };
import countryCurrencyData from '../data/countryCurrency.json' with { type: 'json' };

export interface CurrencyInfo {
  code: string;
  /** グラフのデータがいつからあるか（YYYY-MM-DD） */
  historyFrom: string;
}

export const CURRENCIES: readonly CurrencyInfo[] = currenciesData as CurrencyInfo[];
const SUPPORTED = new Set(CURRENCIES.map((c) => c.code));
const COUNTRY_CURRENCY = countryCurrencyData as Record<string, string[]>;

export function isSupported(code: string): boolean {
  return SUPPORTED.has(code);
}

export function currencyInfo(code: string): CurrencyInfo | undefined {
  return CURRENCIES.find((c) => c.code === code);
}

/** 国で使われている通貨（主なものが先）。無ければ空 */
export function currenciesOfCountry(country: string): string[] {
  return COUNTRY_CURRENCY[country.toUpperCase()] ?? [];
}

/** その通貨を使う国の一覧（検索用） */
export function countriesOfCurrency(code: string): string[] {
  return Object.entries(COUNTRY_CURRENCY)
    .filter(([, list]) => list.includes(code))
    .map(([country]) => country);
}

/** 端末の言語・地域の設定から、自国の通貨を推定する。分からなければ USD */
export function guessHomeCurrency(locales: readonly string[]): string {
  for (const tag of locales) {
    try {
      const region = new Intl.Locale(tag).maximize().region;
      const cur = region ? currenciesOfCountry(region)[0] : undefined;
      if (cur) return cur;
    } catch {
      // 読めない言語のタグは飛ばす
    }
  }
  return 'USD';
}

/** 初めて開いたときの一覧（R-CONV-00）: 自国の通貨と米ドル。自国が米ドルなら米ドルとユーロ */
export function initialCurrencies(home: string): string[] {
  return home === 'USD' ? ['USD', 'EUR'] : [home, 'USD'];
}

const displayNamesCache = new Map<string, Intl.DisplayNames>();
function displayNames(locale: string, type: 'currency' | 'region'): Intl.DisplayNames {
  const key = `${locale}:${type}`;
  let d = displayNamesCache.get(key);
  if (!d) {
    d = new Intl.DisplayNames([locale], { type });
    displayNamesCache.set(key, d);
  }
  return d;
}

export function currencyName(code: string, locale: string): string {
  try {
    return displayNames(locale, 'currency').of(code) ?? code;
  } catch {
    return code;
  }
}

export function countryName(country: string, locale: string): string {
  try {
    return displayNames(locale, 'region').of(country) ?? country;
  } catch {
    return country;
  }
}

/** 国旗の絵文字（国を表すときだけ使う。R-UI-07） */
export function flagEmoji(country: string): string {
  if (!/^[A-Z]{2}$/.test(country)) return '';
  return String.fromCodePoint(...[...country].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

/** 通貨の記号（その言語での短い形） */
export function currencySymbol(code: string, locale: string): string {
  try {
    const part = new Intl.NumberFormat(locale, { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' })
      .formatToParts(0)
      .find((p) => p.type === 'currency');
    return part?.value ?? code;
  } catch {
    return code;
  }
}

/**
 * 検索: 通貨コード・通貨の名前（表示の言語と英語）・国の名前（表示の言語と英語）で引く。
 * 大文字小文字・かなの違いは区別しない。
 */
export function searchCurrencies(query: string, locale: string): CurrencyInfo[] {
  const q = normalize(query);
  if (q === '') return [...CURRENCIES];
  return CURRENCIES.filter((c) => {
    const haystack = [
      c.code,
      currencyName(c.code, locale),
      currencyName(c.code, 'en'),
      ...countriesOfCurrency(c.code).flatMap((cc) => [countryName(cc, locale), countryName(cc, 'en')]),
    ];
    return haystack.some((h) => normalize(h).includes(q));
  });
}

function normalize(s: string): string {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/\s+/g, '');
}

/** すべての国（国と通貨の表にあり、名前を引ける国）を、その言語の名前の順で（T-007） */
export function allCountries(locale: string): string[] {
  return Object.keys(COUNTRY_CURRENCY)
    .filter((c) => /^[A-Z]{2}$/.test(c) && countryName(c, 'en') !== c)
    .sort((a, b) => countryName(a, locale).localeCompare(countryName(b, locale), locale));
}

/**
 * 国の検索: 国の名前（表示の言語と英語）と、2 文字のコードで引く。大文字小文字・かなの違いは区別しない。
 * 名前やコードが入れた文字で始まる国を先に、途中に含む国を後に並べる（「ふ」でアフガニスタンが先頭に来ないように）。
 */
export function searchCountries(query: string, locale: string): string[] {
  const all = allCountries(locale);
  const q = normalize(query);
  if (q === '') return all;
  const keys = (c: string): string[] => [c, countryName(c, locale), countryName(c, 'en')].map(normalize);
  const starts = all.filter((c) => keys(c).some((h) => h.startsWith(q)));
  const contains = all.filter((c) => !starts.includes(c) && keys(c).some((h) => h.includes(q)));
  return [...starts, ...contains];
}

/**
 * 通貨の印に使う国旗の国（T-008。Wise などと同じく、通貨を国旗で示す）。
 * ユーロは EU の旗。コードの先頭 2 文字がその通貨を使う国ならその国、使う国が 1 つだけならその国。
 * 複数の国が共同で使う通貨（XCD・XOF など）は 1 つに決められないので undefined（通貨の記号を出す）。
 */
export function currencyFlagCountry(code: string): string | undefined {
  if (code === 'EUR') return 'EU';
  const countries = countriesOfCurrency(code);
  const head = code.slice(0, 2);
  if (countries.includes(head)) return head;
  return countries.length === 1 ? countries[0] : undefined;
}
