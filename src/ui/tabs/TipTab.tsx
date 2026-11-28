// チップのタブ（R-TIP）。国の習慣を、決まった項目から組み立てて表示する（文言は言語の設定で切り替わる）。
import { useState, type ReactElement } from 'react';
import { useI18n } from '../../i18n';
import { useApp } from '../../state/AppContext';
import { TIP_SCENES, TIPS_CHECKED_DATE, countriesWithTips, suggestedPercents, tipResult, tipSource, tipsFor, type SceneCustom, type TipScene } from '../../core/tip';
import { countryName, currenciesOfCountry, flagEmoji } from '../../core/currencies';
import { crossRate } from '../../core/rates';
import { formatMoney } from '../../core/format';
import { readNumber } from './FeeTab';
import { Sheet } from '../components/Sheet';

function safeHttps(url: string): string | undefined {
  try {
    return new URL(url).protocol === 'https:' ? url : undefined;
  } catch {
    return undefined;
  }
}

export function TipTab(): ReactElement {
  const { t, lang, locale } = useI18n();
  const { country: detected, entitlements, rates, settings } = useApp();
  const [chosen, setChosen] = useState<string>();
  const country = chosen ?? detected ?? settings.lastCountry ?? 'US';
  const [scene, setScene] = useState<TipScene>('restaurant');
  const [bill, setBill] = useState('');
  const [pct, setPct] = useState<number | 'other'>();
  const [otherPct, setOtherPct] = useState('');
  const [people, setPeople] = useState(1);
  const [roundUp, setRoundUp] = useState(false);
  const [picking, setPicking] = useState(false);

  const tips = entitlements.tipCountryAllowed(country) ? tipsFor(country) : undefined;
  const custom: SceneCustom | undefined = tips?.[scene];
  const currency = currenciesOfCountry(country)[0] ?? 'USD';
  const suggestions = suggestedPercents(tips?.restaurant);
  const effectivePct = pct === 'other' ? readNumber(otherPct, locale) : (pct ?? (custom?.level === 'not_expected' ? 0 : suggestions[0]));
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

  const describe = (c: SceneCustom, s: TipScene): string => {
    const parts = [t(`tip.level.${c.level}`)];
    if (c.pct) parts.push(c.pct[0] === c.pct[1] ? t('tip.pctOne', { lo: c.pct[0] }) : t('tip.pctRange', { lo: c.pct[0], hi: c.pct[1] }));
    if (c.amount) {
      const lo = formatMoney(c.amount[0], currency, locale);
      const hi = formatMoney(c.amount[1], currency, locale);
      parts.push(`${t('tip.amountRange', { lo, hi })} ${s === 'porter' ? t('tip.perBag') : s === 'housekeeping' ? t('tip.perDay') : ''}`.trim());
    }
    if (c.ifNoServiceCharge) parts.push(t('tip.ifNoServiceCharge'));
    if (c.serviceChargeUsual) parts.push(t('tip.serviceChargeUsual'));
    return parts.join(' · ');
  };

  const all = countriesWithTips().sort((a, b) => countryName(a, lang).localeCompare(countryName(b, lang), lang));

  return (
    <div className="content">
      <div className="card">
        <button type="button" className="row row--button" onClick={() => setPicking(true)} aria-label={`${t('tip.selectCountry')}: ${countryName(country, lang)}`}>
          <span className="badge" aria-hidden>
            {flagEmoji(country)}
          </span>
          <span className="row__main">
            <span className="row__code">{countryName(country, lang)}</span>
            <span className="row__name">{currency}</span>
          </span>
          <span className="row__name">{t('tip.selectCountry')} ▾</span>
        </button>
      </div>

      {tips ? (
        <section className="card card__pad">
          <div className="segmented" role="group" aria-label={t('tip.country')} style={{ gridAutoFlow: 'row', gridTemplateColumns: '1fr 1fr' }}>
            {TIP_SCENES.map((s) => (
              <button key={s} type="button" aria-pressed={scene === s} onClick={() => setScene(s)}>
                {t(`tip.scene.${s}`)}
              </button>
            ))}
          </div>
          {custom && (
            <p className="hero" style={{ fontSize: 'var(--font-title)' }} data-testid="tip-custom">
              {describe(custom, scene)}
            </p>
          )}
          {source && (
            <p className="note" style={{ margin: 0 }}>
              {t('tip.disclaimer', { date: TIPS_CHECKED_DATE })}{' '}
              {sourceUrl ? (
                <a href={sourceUrl} target="_blank" rel="noopener noreferrer">
                  {source.title}
                </a>
              ) : (
                source.title
              )}
            </p>
          )}
        </section>
      ) : (
        <p className="warn" data-testid="tip-nodata">
          {t('tip.noData')}
        </p>
      )}

      <div className="card">
        <div className="field">
          <label htmlFor="tip-bill">
            {t('tip.bill')}（{currency}）
          </label>
          <input id="tip-bill" className="input input--big" inputMode="decimal" autoComplete="off" value={bill} onChange={(e) => setBill(e.target.value.slice(0, 20))} />
        </div>
        <div className="field">
          <span className="field__label">{t('tip.percent')}</span>
          <div className="chips" role="group" aria-label={t('tip.percent')}>
            {[...(tips && tips.restaurant.level === 'not_expected' ? [0] : []), ...suggestions].map((p) => (
              <button key={p} type="button" className="chip" aria-pressed={effectivePct === p && pct !== 'other'} onClick={() => setPct(p)}>
                {p}%
              </button>
            ))}
            <button type="button" className="chip" aria-pressed={pct === 'other'} onClick={() => setPct('other')}>
              {t('tip.other')}
            </button>
          </div>
          {pct === 'other' && <input className="input" inputMode="decimal" aria-label={t('tip.percent')} value={otherPct} onChange={(e) => setOtherPct(e.target.value.slice(0, 6))} />}
        </div>
        <div className="toggle">
          <span>{t('tip.people')}</span>
          <span className="stepper">
            <button type="button" aria-label={t('tip.decrease')} onClick={() => setPeople((n) => Math.max(1, n - 1))}>
              −
            </button>
            <span className="num" aria-live="polite" data-testid="tip-people">
              {people}
            </span>
            <button type="button" aria-label={t('tip.increase')} onClick={() => setPeople((n) => Math.min(50, n + 1))}>
              +
            </button>
          </span>
        </div>
        <label className="toggle">
          <span>{t('tip.roundUp')}</span>
          <input type="checkbox" checked={roundUp} onChange={(e) => setRoundUp(e.target.checked)} />
        </label>
      </div>

      {result && (
        <section className="card card__pad" aria-live="polite">
          <dl className="result-grid">
            <dt>{t('tip.tip')}</dt>
            <dd>{formatMoney(result.tip, currency, locale)}</dd>
            <dt>{t('tip.total')}</dt>
            <dd>
              {formatMoney(result.total, currency, locale)}
              {toHome(result.total) && <div className="note" style={{ margin: 0 }}>{toHome(result.total)}</div>}
            </dd>
            <dt>{t('tip.perPerson')}</dt>
            <dd className="hero" style={{ fontSize: 'var(--font-title)', margin: 0 }} data-testid="tip-per-person">
              {formatMoney(result.perPerson, currency, locale)}
              {toHome(result.perPerson) && <div className="note" style={{ margin: 0, fontWeight: 400 }}>{toHome(result.perPerson)}</div>}
            </dd>
          </dl>
        </section>
      )}

      <Sheet open={picking} title={t('tip.selectCountry')} onClose={() => setPicking(false)}>
        <ul className="list card">
          {all.map((c) => (
            <li key={c}>
              <button
                type="button"
                className="row row--button"
                onClick={() => {
                  setChosen(c);
                  setPct(undefined);
                  setPicking(false);
                }}
              >
                <span className="badge" aria-hidden>
                  {flagEmoji(c)}
                </span>
                <span className="row__main">
                  <span className="row__code">{countryName(c, lang)}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Sheet>
    </div>
  );
}
