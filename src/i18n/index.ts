// 文言（R-I18N-01, 02）。言語ごとの JSON と、小さな自前の関数だけで扱う（設計書 6 節）。
// 文言は言語の設定で、数字の書き方は端末の地域の設定で決める（設計書 9.3 節）。
import { createContext, useContext } from 'react';
import ja from './ja.json';
import en from './en.json';

export type Lang = 'ja' | 'en';
export type MessageKey = keyof typeof ja;
const DICTS: Record<Lang, Record<MessageKey, string>> = { ja, en };

export function resolveLang(pref: 'auto' | Lang, deviceLanguages: readonly string[]): Lang {
  if (pref !== 'auto') return pref;
  for (const l of deviceLanguages) {
    const base = l.toLowerCase().split('-')[0];
    if (base === 'ja' || base === 'en') return base;
  }
  return 'en';
}

export type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

export function makeTranslate(lang: Lang): Translate {
  const dict = DICTS[lang];
  return (key, params) => {
    const template = dict[key] ?? key;
    if (!params) return template;
    return template.replace(/\{(\w+)\}/g, (m, name: string) => (name in params ? String(params[name]) : m));
  };
}

export interface I18n {
  lang: Lang;
  /** 数字・日付の書き方に使う地域（端末の設定） */
  locale: string;
  t: Translate;
}

export const I18nContext = createContext<I18n>({ lang: 'en', locale: 'en-US', t: makeTranslate('en') });

export function useI18n(): I18n {
  return useContext(I18nContext);
}
