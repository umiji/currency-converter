// アプリ全体の枠（上の帯・中身・下のタブの 3 段）と、共有する状態。
import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { I18nContext, makeTranslate, resolveLang, type I18n, type MessageKey } from '../i18n';
import { AppContext, type AppState } from '../state/AppContext';
import { useRates } from '../state/useRates';
import { defaultSettings, validateConverter, validateSettings, type ConverterState, type Settings } from '../state/settings';
import { load, requestPersistence, save } from '../platform/storage';
import { currentCountry, permissionState } from '../platform/geo';
import { currentTier, installHint } from '../platform/device';
import { promptInstall, useInstallState } from '../platform/install';
import { createEntitlements, tabFlag, type TabId, type Tier } from '../core/entitlements';
import { countryName, currenciesOfCountry, currencyName, flagEmoji, guessHomeCurrency, initialCurrencies } from '../core/currencies';
import { StatusChip } from './components/StatusChip';
import { Alert } from './components/Sheet';
import { InstallBar, IosInstallSheet, type InstallBarKind } from './components/InstallPrompt';
import { IconChart, IconConvert, IconExchange, IconGear, IconLocate, IconMore, IconTip } from './components/icons';
import { ConverterTab } from './tabs/ConverterTab';
import { ChartTab } from './tabs/ChartTab';
import { FeeTab } from './tabs/FeeTab';
import { TipTab } from './tabs/TipTab';
import { CalcTab } from './tabs/CalcTab';
import { AtmTab } from './tabs/AtmTab';
import { MoreDrawer, MORE_TABS } from './MoreDrawer';
import { SettingsSheet } from './SettingsSheet';

/** 下のタブに並べる機能。残りは「その他」のサイドバーに並べる（T-010、MoreDrawer.tsx） */
const TABS: { id: TabId; icon: (p: { title?: string }) => ReactElement }[] = [
  { id: 'converter', icon: IconConvert },
  { id: 'chart', icon: IconChart },
  { id: 'fee', icon: IconExchange },
  { id: 'tip', icon: IconTip },
];

const INSTALL_SNOOZE_MS = 30 * 24 * 3600e3;
/** Android で、ブラウザーのインストールの合図をこれだけ待っても来なければ、メニューの手順を出す */
const INSTALL_PROMPT_WAIT_MS = 3000;
/** iPhone の手順の小窓を、開いてから少し間を置いて出す（画面が落ち着いてから） */
const IOS_GUIDE_DELAY_MS = 1200;

interface Suggestion {
  country: string;
  code: string;
  kind: 'add' | 'move';
  others: string[];
}

export function App({ onUpdate }: { onUpdate?: { available: boolean; apply: () => void } }): ReactElement {
  const deviceLanguages = navigator.languages?.length ? navigator.languages : [navigator.language];
  const locale = deviceLanguages[0] ?? 'en-US';
  const home0 = guessHomeCurrency(deviceLanguages);

  const [settings, setSettings] = useState<Settings>(() => defaultSettings(home0));
  const [converter, setConverterState] = useState<ConverterState>(() => ({ codes: initialCurrencies(home0), active: home0, amount: 100 }));
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<TabId>('converter');
  const [editing, setEditing] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [tier, setTier] = useState<Tier>('free');
  const [country, setCountry] = useState<string>();
  const [suggestion, setSuggestion] = useState<Suggestion>();
  const [toastText, setToastText] = useState<string>();
  const toastTimer = useRef<number | undefined>(undefined);
  const rates = useRates();
  const install = useInstallState();
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [promptWaited, setPromptWaited] = useState(false);

  const lang = resolveLang(settings.lang, deviceLanguages);
  const i18n: I18n = useMemo(() => ({ lang, locale, t: makeTranslate(lang) }), [lang, locale]);
  const { t } = i18n;
  const entitlements = useMemo(() => createEntitlements(tier), [tier]);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = t('app.name');
  }, [lang, t]);

  // 保存した設定と一覧を読む
  useEffect(() => {
    void (async () => {
      const [s, c, savedTier] = await Promise.all([load('settings', validateSettings), load('converter', validateConverter), load('tier', (x) => (x === 'pro' || x === 'free' ? x : undefined))]);
      if (s) setSettings(s);
      if (c) setConverterState(c);
      if (savedTier) setTier(savedTier);
      setLoaded(true);
      void requestPersistence();
      // 購入の状態は、確かめられたときだけ上書きする（圏外では保存した状態を使う。R-PRO-03）
      try {
        const live = await currentTier();
        setTier(live);
        await save('tier', live);
      } catch {
        // 確かめられなければ、保存した状態のまま
      }
    })();
  }, []);

  useEffect(() => {
    if (loaded) void save('settings', settings);
  }, [settings, loaded]);
  useEffect(() => {
    if (!loaded) return;
    const id = window.setTimeout(() => void save('converter', converter), 300);
    return () => window.clearTimeout(id);
  }, [converter, loaded]);

  const updateSettings = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), []);
  const setConverter = useCallback((next: ConverterState | ((prev: ConverterState) => ConverterState)) => setConverterState(next), []);
  const toast = useCallback((message: string) => {
    setToastText(message);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastText(undefined), 2500);
  }, []);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const converterRef = useRef(converter);
  converterRef.current = converter;

  /** 位置から国を判定し、提案を決める（R-LOC-01〜08） */
  const checkLocation = useCallback(
    async (manual: boolean) => {
      const res = await currentCountry();
      if (!res.ok) {
        if (manual) toast(t(res.reason === 'denied' ? 'location.denied' : 'location.unknown'));
        return;
      }
      updateSettings({ locationOnOpen: settingsRef.current.locationOnOpen || manual, lastCountry: res.country });
      setCountry(res.country);
      const s = settingsRef.current;
      if (!manual && s.declinedCountry === res.country) return;
      if (s.declinedCountry && s.declinedCountry !== res.country) updateSettings({ declinedCountry: undefined });
      const [code, ...others] = currenciesOfCountry(res.country);
      if (!code) return;
      const codes = converterRef.current.codes;
      if (codes[0] === code) return;
      setSuggestion({ country: res.country, code, kind: codes.includes(code) ? 'move' : 'add', others });
    },
    [t, toast, updateSettings],
  );

  // 開いたとき・表に戻ったとき、許可済みなら位置を確かめる（DD-08）
  useEffect(() => {
    if (!loaded) return;
    const run = async (): Promise<void> => {
      if (!settingsRef.current.locationOnOpen) return;
      if ((await permissionState()) !== 'granted') return;
      await checkLocation(false);
    };
    void run();
    const onVisible = (): void => {
      if (document.visibilityState === 'visible') void run();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [loaded, checkLocation]);

  const acceptSuggestion = (position: 'top' | 'bottom'): void => {
    if (!suggestion) return;
    const { code } = suggestion;
    setConverterState((c) => {
      const rest = c.codes.filter((x) => x !== code);
      const codes = position === 'top' ? [code, ...rest] : [...rest, code];
      return { ...c, codes };
    });
    setSuggestion(undefined);
  };
  const declineSuggestion = (): void => {
    if (suggestion) updateSettings({ declinedCountry: suggestion.country });
    setSuggestion(undefined);
  };

  const goTab = useCallback((next: TabId) => {
    setEditing(false);
    setTab(next);
  }, []);

  const app: AppState = {
    rates,
    settings,
    updateSettings,
    converter,
    setConverter,
    entitlements,
    country,
    locateNow: () => void checkLocation(true),
    goTab,
    toast,
  };

  // ホーム画面への追加・インストールの案内（R-OFF-05、T-009）。閉じたら 30 日は自動で出さない
  const hint = installHint();
  const installSnoozed = settings.installDismissedAt !== undefined && Date.now() - settings.installDismissedAt <= INSTALL_SNOOZE_MS;
  const dismissInstall = useCallback(() => updateSettings({ installDismissedAt: Date.now() }), [updateSettings]);
  let installBarKind: InstallBarKind | undefined;
  if (hint === 'inApp') installBarKind = 'inApp';
  else if (install.canPrompt) installBarKind = 'prompt';
  else if (hint === 'android' && promptWaited && !install.installed) installBarKind = 'android';
  const showInstallBar = loaded && !installSnoozed && installBarKind !== undefined;

  useEffect(() => {
    if (hint !== 'android') return;
    const id = window.setTimeout(() => setPromptWaited(true), INSTALL_PROMPT_WAIT_MS);
    return () => window.clearTimeout(id);
  }, [hint]);

  // iPhone の Safari では、読み込みが済んだら手順の小窓を出す
  useEffect(() => {
    if (!loaded || hint !== 'ios' || installSnoozed) return;
    const id = window.setTimeout(() => setIosGuideOpen(true), IOS_GUIDE_DELAY_MS);
    return () => window.clearTimeout(id);
    // 閉じた直後に installSnoozed が変わっても、もう一度は出さない
  }, [loaded, hint]);

  const closeIosGuide = (): void => {
    setIosGuideOpen(false);
    dismissInstall();
  };
  const runInstall = async (): Promise<void> => {
    const outcome = await promptInstall();
    // 断られたら、しばらくバーを出さない（ブラウザーのメニューからはいつでも入れられる）
    if (outcome === 'dismissed') dismissInstall();
  };
  const installAction =
    hint === 'ios' ? { label: t('settings.installIos'), run: () => setIosGuideOpen(true) } : install.canPrompt ? { label: t('settings.install'), run: () => void runInstall() } : undefined;

  const visibleTabs = TABS.filter((x) => entitlements.isEnabled(tabFlag(x.id)));
  const suggestionName = suggestion ? currencyName(suggestion.code, lang) : '';

  return (
    <I18nContext.Provider value={i18n}>
      <AppContext.Provider value={app}>
        <div className="app">
          <header className="topbar">
            <div className="topbar__row">
              {/* サービス名（T-012）。どの言語でも同じ名前を出す */}
              <span className="topbar__brand">
                <img src="icon-192.png" alt="" width={22} height={22} />
                Travel FX
              </span>
              {tab === 'converter' && (
                <>
                  <button type="button" className="icon-btn" aria-label={t('converter.locate')} onClick={() => void checkLocation(true)}>
                    <IconLocate />
                  </button>
                  <button type="button" className="text-btn" onClick={() => setEditing((e) => !e)}>
                    {editing ? t('common.done') : t('common.edit')}
                  </button>
                </>
              )}
              <button type="button" className="icon-btn" aria-label={t('common.settings')} onClick={() => setSettingsOpen(true)}>
                <IconGear />
              </button>
            </div>
            <h1 className="topbar__title">{t(`tab.${tab}` as MessageKey)}</h1>
            <StatusChip rates={rates} />
          </header>

          <main style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            {showInstallBar && installBarKind && <InstallBar kind={installBarKind} onInstall={() => void runInstall()} onDismiss={dismissInstall} />}
            {onUpdate?.available && (
              <div className="banner" role="status" style={{ marginInline: 'var(--space-4)' }}>
                <p>{t('update.available')}</p>
                <button type="button" className="text-btn" onClick={onUpdate.apply}>
                  {t('update.reload')}
                </button>
              </div>
            )}
            {tab === 'converter' && <ConverterTab editing={editing} />}
            {tab === 'chart' && <ChartTab />}
            {tab === 'fee' && <FeeTab />}
            {tab === 'tip' && <TipTab />}
            {tab === 'calc' && <CalcTab />}
            {tab === 'atm' && <AtmTab />}
          </main>

          <nav className="tabbar" aria-label="tabs">
            {visibleTabs.map(({ id, icon: Icon }) => (
              <button key={id} type="button" className="tabbar__btn" aria-current={tab === id ? 'page' : undefined} onClick={() => goTab(id)}>
                <Icon />
                {t(`tab.${id}` as MessageKey)}
              </button>
            ))}
            <button
              type="button"
              className="tabbar__btn"
              aria-current={MORE_TABS.has(tab) ? 'page' : undefined}
              aria-expanded={moreOpen}
              aria-haspopup="dialog"
              onClick={() => setMoreOpen(true)}
            >
              <IconMore />
              {t('tab.more')}
            </button>
          </nav>
        </div>

        <MoreDrawer
          open={moreOpen}
          current={tab}
          isEnabled={(id) => entitlements.isEnabled(tabFlag(id))}
          onPick={(id) => {
            setMoreOpen(false);
            goTab(id);
          }}
          onClose={() => setMoreOpen(false)}
        />

        <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} install={installAction} installNote={hint === 'android' && !install.canPrompt && !install.installed ? t('install.android') : undefined} />

        <IosInstallSheet open={iosGuideOpen && suggestion === undefined} onClose={closeIosGuide} />

        <Alert
          open={suggestion !== undefined}
          title={suggestion ? t('location.title', { flag: flagEmoji(suggestion.country), country: countryName(suggestion.country, lang) }) : ''}
          text={
            suggestion
              ? [
                  t(suggestion.kind === 'add' ? 'location.addQuestion' : 'location.moveQuestion', { name: suggestionName, code: suggestion.code }),
                  suggestion.others.length > 0 ? t('location.otherCurrencies', { codes: suggestion.others.join(', ') }) : '',
                ]
                  .filter(Boolean)
                  .join(' ')
              : undefined
          }
          actions={
            suggestion?.kind === 'add'
              ? [
                  { label: t('location.addTop'), onClick: () => acceptSuggestion('top'), primary: true },
                  { label: t('location.addBottom'), onClick: () => acceptSuggestion('bottom') },
                  { label: t('location.no'), onClick: declineSuggestion },
                ]
              : [
                  { label: t('location.moveTop'), onClick: () => acceptSuggestion('top'), primary: true },
                  { label: t('location.no'), onClick: declineSuggestion },
                ]
          }
          onClose={declineSuggestion}
        />

        {toastText && (
          <div className="toast" role="status">
            {toastText}
          </div>
        )}
      </AppContext.Provider>
    </I18nContext.Provider>
  );
}
