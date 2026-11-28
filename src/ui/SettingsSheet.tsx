// 設定の画面。
import { useState, type ReactElement } from 'react';
import { useI18n } from '../i18n';
import { useApp } from '../state/AppContext';
import { currencyName } from '../core/currencies';
import { readNumber } from './tabs/FeeTab';
import { Sheet } from './components/Sheet';
import { CurrencyPicker } from './components/CurrencyPicker';
import { IconChevronRight, IconUpDown } from './components/icons';

export function SettingsSheet({ open, onClose }: { open: boolean; onClose: () => void }): ReactElement {
  const { t, lang, locale } = useI18n();
  const { settings, updateSettings } = useApp();
  const [fee, setFee] = useState(String(settings.cardFee));
  const [picking, setPicking] = useState(false);

  return (
    <Sheet open={open} title={t('settings.title')} onClose={onClose}>
      <div className="card">
        <label className="form-row" style={{ borderBlockStart: 0 }}>
          <span>{t('settings.language')}</span>
          <span className="form-row__picker">
            <select className="form-row__select" value={settings.lang} onChange={(e) => updateSettings({ lang: e.target.value as 'auto' | 'ja' | 'en' })}>
              <option value="auto">{t('settings.language.auto')}</option>
              <option value="ja">日本語</option>
              <option value="en">English</option>
            </select>
            <IconUpDown />
          </span>
        </label>
        <button type="button" className="row row--button" style={{ borderBlockStart: '0.5px solid var(--color-separator)' }} onClick={() => setPicking(true)}>
          <span className="row__main">
            <span className="row__name">{t('settings.home')}</span>
            <span className="row__code">
              {settings.home} · {currencyName(settings.home, lang)}
            </span>
          </span>
          <span className="chevron" aria-hidden>
            <IconChevronRight />
          </span>
        </button>
        <label className="form-row">
          <span>{t('settings.cardFee')}</span>
          <span className="pct-field">
            <input
              id="set-fee"
              className="pct-field__input num"
              inputMode="decimal"
              value={fee}
              onChange={(e) => {
                setFee(e.target.value.slice(0, 6));
                const n = readNumber(e.target.value, locale);
                if (n !== undefined && n >= 0 && n <= 100) updateSettings({ cardFee: n });
              }}
            />
            <span aria-hidden>%</span>
          </span>
        </label>
        <label className="form-row">
          <span>
            {t('settings.location')}
            <span className="row__name" style={{ display: 'block', whiteSpace: 'normal' }}>
              {t('settings.locationHint')}
            </span>
          </span>
          <input
            type="checkbox"
            role="switch"
            className="switch"
            checked={settings.locationOnOpen}
            onChange={(e) => updateSettings({ locationOnOpen: e.target.checked })}
          />
        </label>
      </div>
      <h2 className="section-title">{t('settings.about')}</h2>
      <div className="card card__pad">
        <p style={{ margin: 0 }}>{t('settings.aboutText')}</p>
        <p className="note" style={{ marginInline: 0 }}>
          {t('settings.version', { version: __APP_VERSION__ })}
        </p>
      </div>
      <CurrencyPicker
        open={picking}
        title={t('settings.home')}
        onClose={() => setPicking(false)}
        onPick={(code) => {
          updateSettings({ home: code });
          setPicking(false);
        }}
        existing={[settings.home]}
      />
    </Sheet>
  );
}
