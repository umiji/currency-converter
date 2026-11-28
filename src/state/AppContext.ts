// アプリ全体で共有する状態（変わる頻度が低いものだけ）。
import { createContext, useContext } from 'react';
import type { Entitlements, TabId } from '../core/entitlements';
import type { ConverterState, Settings } from './settings';
import type { RatesState } from './useRates';

export interface AppState {
  rates: RatesState;
  settings: Settings;
  updateSettings: (patch: Partial<Settings>) => void;
  converter: ConverterState;
  setConverter: (next: ConverterState | ((prev: ConverterState) => ConverterState)) => void;
  entitlements: Entitlements;
  /** 今いる国（判定できたとき） */
  country?: string;
  /** 「現在地から提案」を押したとき */
  locateNow: () => void;
  goTab: (tab: TabId) => void;
  toast: (message: string) => void;
}

export const AppContext = createContext<AppState | null>(null);

export function useApp(): AppState {
  const v = useContext(AppContext);
  if (!v) throw new Error('AppContext missing');
  return v;
}
