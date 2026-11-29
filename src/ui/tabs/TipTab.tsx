// チップのタブ（R-TIP、T-007。docs/tip-tab-redesign.md）。
// 上から: 国の行 → その国の 4 場面の目安の一覧 → 計算のカード → 結果のカード。
import { useState, type ReactElement } from 'react';
import { useI18n, type MessageKey } from '../../i18n';
import { useApp } from '../../state/AppContext';
import { TIP_SCENES, TIPS_CHECKED_DATE, suggestedPercents, tipResult, tipSource, tipsFor, type SceneCustom, type TipLevel, type TipScene } from '../../core/tip';
import { countryName, currenciesOfCountry, flagEmoji } from '../../core/currencies';
import { CurrencyMark } from '../components/CurrencyMark';
import { crossRate } from '../../core/rates';
import { formatMoney } from '../../core/format';
import { readNumber } from './FeeTab';
import { CountryPicker } from './CountryPicker';
import { IconChevronRight } from '../components/icons';

function safeHttps(url: string): string | undefined {
  try {
    return new URL(url).protocol === 'https:' ? url : undefined;
  } catch {
    return undefined;
  }
}

/** 出典の題（「Post Office — Guide to …」）から、発行元の名前だけを取る */
function publisher(title: string): string {
  return title.split(' — ')[0] ?? title;
}

/** 要否の札の強さ。色に加えて文字でも示す（T-04） */
const LEVEL_TONE: Record<TipLevel, 'strong' | 'mild' | 'none'> = {
  expected: 'strong',
  customary: 'strong',
  round_up: 'mild',
  optional: 'mild',
  not_expected: 'none',
};

export function TipTab(): ReactElement {
  const { t, lang, locale } = useI18n();
  const { country: detected, entitlements, rates, settings } = useApp();
  const [chosen, setChosen] = useState<string>();
  const country = chosen ?? detected ?? settings.lastCountry ?? 'US';
  const [bill, setBill] = useState('');
  const [pct, setPct] = useState<number | 'other'>();
  const [otherPct, setOtherPct] = useState('');
  const [people, setPeople] = useState(1);
  const [roundUp, setRoundUp] = useState(false);
  const [picking, setPicking] = useState(false);

  const guideFor = (c: string): ReturnType<typeof tipsFor> => (entitlements.tipCountryAllowed(c) ? tipsFor(c) : undefined);
  const tips = guideFor(country);
  const currency = currenciesOfCountry(country)[0] ?? 'USD';
  const restaurant = tips?.restaurant;
  const suggestions = suggestedPercents(restaurant);
  const presets = [...(restaurant?.level === 'not_expected' ? [0] : []), ...suggestions];
  const effectivePct = pct === 'other' ? readNumber(otherPct, locale) : (pct ?? presets[0]);
  const billNum = readNumber(bill, locale);
  const result = billNum !== undefined && effectivePct !== undefined ? tipResult(billNum, effectivePct, people, currency, roundUp) : undefined;
  const table = rates.stored?.payload.rates;
  const toHome = (v: number): string | undefined => {
    if (!table || currency === settings.home) return undefined;
    const r = crossRate(table, currency, settings.home);
    return r === undefined ? undefined : formatMoney(v * r, settings.home, locale);
  };
  const source = tips ? tipSource(tips) : undefined;
  const sourceUrl = source ? safeHttps(source.url) : undefined;

  /** 場面の行の右側の文字（相場と条件）。要否は札で別に出す */
  const detail = (c: SceneCustom, s: TipScene): string => {
    const parts: string[] = [];
    if (c.pct) parts.push(c.pct[0] === c.pct[1] ? `${c.pct[0]}%` : t('tip.range', { lo: c.pct[0], hi: `${c.pct[1]}%` }));
    if (c.amount) {
      const range = t('tip.range', { lo: formatMoney(c.amount[0], currency, locale), hi: formatMoney(c.amount[1], currency, locale) });
      parts.push(s === 'porter' ? `${range} ${t('tip.perBag')}` : s === 'housekeeping' ? `${range} ${t('tip.perDay')}` : range);
    }
    if (c.ifNoServiceCharge) parts.push(t('tip.ifNoServiceCharge'));
    if (c.serviceChargeUsual) parts.push(t('tip.serviceChargeUsual'));
    return parts.join(' ・ ');
  };

  const isGroup = people > 1;
  const heroValue = result ? (isGroup ? result.perPerson : result.total) : undefined;

  return (
    <div className="content">
      <div className="card">
        <button type="button" className="row row--button country-row" onClick={() => setPicking(true)} aria-label={`${t('tip.selectCountry')}: ${countryName(country, lang)}`}>
          <span className="flag" aria-hidden>
            {flagEmoji(country)}
          </span>
          <span className="row__main">
            <span className="country-row__name">{countryName(country, lang)}</span>
            <span className="row__name">{t('tip.currency', { code: currency })}</span>
          </span>
          <span className="chevron" aria-hidden>
            <IconChevronRight />
          </span>
        </button>
      </div>

      {tips ? (
        <>
          <h2 className="section-title">{t('tip.guideTitle')}</h2>
          <ul className="list card" data-testid="tip-guide">
            {TIP_SCENES.map((s) => {
              const c = tips[s];
              return (
                <li key={s} className="guide-row" data-testid={s === 'restaurant' ? 'tip-custom' : undefined}>
                  <span className="guide-row__scene">{t(`tip.scene.${s}` as MessageKey)}</span>
                  <span className="guide-row__info">
                    <span className={`level level--${LEVEL_TONE[c.level]}`}>{t(`tip.level.${c.level}` as MessageKey)}</span>
                    {detail(c, s) && <span className="guide-row__detail num">{detail(c, s)}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          {source && (
            <p className="note">
              {t('tip.disclaimer', { date: TIPS_CHECKED_DATE })}{' '}
              {sourceUrl ? (
                <a className="source-link" href={sourceUrl} target="_blank" rel="noopener noreferrer" title={source.title}>
                  {publisher(source.title)}
                </a>
              ) : (
                publisher(source.title)
              )}
            </p>
          )}
        </>
      ) : (
        <p className="warn" data-testid="tip-nodata">
          {t('tip.noData')}
        </p>
      )}

      <h2 className="section-title">{t('tip.calcTitle')}</h2>
      <div className="card">
        <div className="fx__row">
          <label className="fx__field">
            <span className="fx__label">{t('tip.bill')}</span>
            <input
              className="fx__input num"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              value={bill}
              onChange={(e) => setBill(e.target.value.slice(0, 20))}
            />
          </label>
          <span className="fx__currency fx__currency--static">
            <CurrencyMark code={currency} locale={locale} className="fx__symbol" />
            {currency}
          </span>
        </div>

        <div className="form-row form-row--stack">
          <span id="tip-pct-label">{t('tip.percent')}</span>
          <div className="segmented" role="group" aria-labelledby="tip-pct-label">
            {presets.map((p) => (
              <button key={p} type="button" aria-pressed={pct !== 'other' && effectivePct === p} onClick={() => setPct(p)}>
                {p}%
              </button>
            ))}
            <button type="button" aria-pressed={pct === 'other'} onClick={() => setPct('other')}>
              {t('tip.other')}
            </button>
          </div>
        </div>
        {pct === 'other' && (
          <label className="form-row">
            <span>{t('tip.customPct')}</span>
            <span className="pct-field">
              <input className="pct-field__input num" inputMode="decimal" autoComplete="off" placeholder="0" autoFocus value={otherPct} onChange={(e) => setOtherPct(e.target.value.slice(0, 6))} />
              <span aria-hidden>%</span>
            </span>
          </label>
        )}

        <div className="form-row">
          <span>{t('tip.people')}</span>
          <span className="ios-stepper">
            <button type="button" aria-label={t('tip.decrease')} disabled={people <= 1} onClick={() => setPeople((n) => Math.max(1, n - 1))}>
              −
            </button>
            <span className="ios-stepper__value num" aria-live="polite" data-testid="tip-people">
              {people}
            </span>
            <button type="button" aria-label={t('tip.increase')} disabled={people >= 50} onClick={() => setPeople((n) => Math.min(50, n + 1))}>
              +
            </button>
          </span>
        </div>

        <label className="form-row">
          <span>{t('tip.roundUp')}</span>
          <input type="checkbox" role="switch" className="switch" checked={roundUp} onChange={(e) => setRoundUp(e.target.checked)} />
        </label>
      </div>

      {result && heroValue !== undefined && (
        <section className="card result" aria-live="polite">
          <span className="result__label">{isGroup ? t('tip.perPerson') : t('tip.total')}</span>
          <span className="result__amount num" data-testid="tip-per-person">
            {formatMoney(heroValue, currency, locale)}
          </span>
          {toHome(heroValue) && <span className="result__home num">≈ {toHome(heroValue)}</span>}
          <dl className="result__facts">
            <div>
              <dt>{t('tip.tip')}</dt>
              <dd className="num">{formatMoney(result.tip, currency, locale)}</dd>
            </div>
            <div>
              <dt>{isGroup ? t('tip.total') : t('tip.billLabel')}</dt>
              <dd className="num">{formatMoney(isGroup ? result.total : (billNum ?? 0), currency, locale)}</dd>
            </div>
          </dl>
        </section>
      )}

      <CountryPicker
        open={picking}
        current={country}
        here={detected}
        subtitle={(c) => (guideFor(c) !== undefined ? (currenciesOfCountry(c)[0] ?? '') : t('tip.noGuide'))}
        onPick={(c) => {
          setChosen(c);
          setPct(undefined);
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
      />
    </div>
  );
}
