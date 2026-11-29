// 海外キャッシングのページ（T-010。データは src/data/atmGuide.ts）。
// 上から: 地域の選択 → 選んだ国の違い（特殊な国だけ） → 仕組み → かかるお金 → 出発前の準備 → ATM の手順 → 損しやすい点 → 利息の例 → 出典。
// 手順と損しやすい点はどの国でも同じなので、国を選んでも常に出す。
import { useState, type ReactElement } from 'react';
import { useI18n, type Lang } from '../../i18n';
import { useApp } from '../../state/AppContext';
import { countryName, flagEmoji } from '../../core/currencies';
import { formatMoney } from '../../core/format';
import {
  ATM_ABOUT,
  ATM_COSTS,
  ATM_GUIDE_CHECKED,
  ATM_PITFALLS,
  ATM_PREP,
  ATM_SOURCES,
  ATM_STEPS,
  EXAMPLE_APR,
  EXAMPLE_DAYS,
  SPECIAL_REGIONS,
  cashAdvanceInterest,
  regionForCountry,
  type GuideItem,
  type GuideSource,
  type SpecialRegion,
  type Text,
} from '../../data/atmGuide';
import { IconCheck, IconGlobe, IconWarn } from '../components/icons';

const GENERAL = 'general';

function pick(text: Text, lang: Lang): string {
  return text[lang];
}

function regionName(r: SpecialRegion, lang: Lang): string {
  return r.name ? pick(r.name, lang) : countryName(r.flag, lang);
}

export function AtmTab(): ReactElement {
  const { t, lang, locale } = useI18n();
  const { country: detected, settings } = useApp();
  const [chosen, setChosen] = useState<string>();
  const selectedId = chosen ?? regionForCountry(detected ?? settings.lastCountry)?.id ?? GENERAL;
  const region = SPECIAL_REGIONS.find((r) => r.id === selectedId);

  const emphasisLabel = (item: GuideItem): string | undefined =>
    item.emphasis === 'danger' ? t('atm.danger') : item.emphasis === 'warn' ? t('atm.warn') : undefined;

  const itemBody = (item: GuideItem): ReactElement => (
    <span className="guide-item__body">
      <span className="guide-item__title">
        {pick(item.title, lang)}
        {emphasisLabel(item) && <span className={`tag tag--${item.emphasis}`}>{emphasisLabel(item)}</span>}
      </span>
      {item.body && <span className="guide-item__text">{pick(item.body, lang)}</span>}
    </span>
  );

  // 利息の例。自国通貨で、切りのよい額（円なら 10 万円、それ以外は 1,000）
  const exampleAmount = settings.home === 'JPY' ? 100000 : settings.home === 'KRW' || settings.home === 'VND' || settings.home === 'IDR' ? 1000000 : 1000;
  const sources: GuideSource[] = [ATM_SOURCES.visa, ATM_SOURCES.jcb, ATM_SOURCES.saison, ...(region ? [ATM_SOURCES[region.src]] : [])];

  return (
    <div className="content atm">
      <div className="region-picker" role="group" aria-label={t('atm.regionLabel')}>
        <button type="button" className="region-chip" aria-pressed={selectedId === GENERAL} onClick={() => setChosen(GENERAL)}>
          <span className="region-chip__icon" aria-hidden>
            <IconGlobe />
          </span>
          {t('atm.general')}
        </button>
        {SPECIAL_REGIONS.map((r) => (
          <button key={r.id} type="button" className="region-chip" aria-pressed={selectedId === r.id} onClick={() => setChosen(r.id)}>
            <span className="region-chip__flag" aria-hidden>
              {flagEmoji(r.flag)}
            </span>
            {regionName(r, lang)}
          </button>
        ))}
      </div>

      {region ? (
        <section aria-labelledby="atm-region-title">
          <h2 id="atm-region-title" className="section-title">
            {t('atm.regionTitle', { name: regionName(region, lang) })}
          </h2>
          <div className="card region-card" data-testid="atm-region">
            <dl className="region-facts">
              {region.facts.map((f) => (
                <div key={f.label.en} className="region-fact">
                  <dt>{pick(f.label, lang)}</dt>
                  <dd>{pick(f.value, lang)}</dd>
                </div>
              ))}
            </dl>
            <ul className="guide-list">
              {region.tips.map((tip) => (
                <li key={tip.title.en} className={`guide-item${tip.emphasis ? ` guide-item--${tip.emphasis}` : ''}`}>
                  <span className="guide-item__mark" aria-hidden>
                    {tip.emphasis ? <IconWarn /> : <IconCheck />}
                  </span>
                  {itemBody(tip)}
                </li>
              ))}
            </ul>
          </div>
          <p className="note">{t('atm.regionThen')}</p>
        </section>
      ) : (
        <p className="note" data-testid="atm-general">
          {t('atm.generalHint')}
        </p>
      )}

      <h2 className="section-title">{t('atm.aboutTitle')}</h2>
      <ul className="card guide-list">
        {ATM_ABOUT.map((item) => (
          <li key={item.title.en} className="guide-item">
            {itemBody(item)}
          </li>
        ))}
      </ul>

      <h2 className="section-title">{t('atm.costsTitle')}</h2>
      <ul className="card guide-list">
        {ATM_COSTS.map((item) => (
          <li key={item.title.en} className={`guide-item${item.emphasis ? ` guide-item--${item.emphasis}` : ''}`}>
            {itemBody(item)}
          </li>
        ))}
      </ul>

      <h2 className="section-title">{t('atm.prepTitle')}</h2>
      <ul className="card guide-list">
        {ATM_PREP.map((text) => (
          <li key={text.en} className="guide-item">
            <span className="guide-item__mark guide-item__mark--check" aria-hidden>
              <IconCheck />
            </span>
            <span className="guide-item__body">
              <span className="guide-item__text guide-item__text--main">{pick(text, lang)}</span>
            </span>
          </li>
        ))}
      </ul>

      <h2 className="section-title">{t('atm.stepsTitle')}</h2>
      <ol className="card guide-list atm-steps" data-testid="atm-steps">
        {ATM_STEPS.map((item, i) => (
          <li key={item.title.en} className={`guide-item${item.emphasis ? ` guide-item--${item.emphasis}` : ''}`}>
            <span className="atm-step__num" aria-hidden>
              {i + 1}
            </span>
            {itemBody(item)}
          </li>
        ))}
      </ol>

      <h2 className="section-title">{t('atm.pitfallsTitle')}</h2>
      <ul className="card guide-list" data-testid="atm-pitfalls">
        {ATM_PITFALLS.map((item) => (
          <li key={item.title.en} className={`guide-item guide-item--${item.emphasis ?? 'warn'}`}>
            <span className="guide-item__mark" aria-hidden>
              <IconWarn />
            </span>
            {itemBody(item)}
          </li>
        ))}
      </ul>

      <h2 className="section-title">{t('atm.interestTitle')}</h2>
      <div className="card" data-testid="atm-interest">
        <p className="interest__lead">{t('atm.interestLead', { amount: formatMoney(exampleAmount, settings.home, locale), apr: EXAMPLE_APR })}</p>
        <ul className="interest__rows">
          {EXAMPLE_DAYS.map((days) => (
            <li key={days} className="interest__row">
              <span>{t('atm.interestDays', { days })}</span>
              <span className="num interest__value">{formatMoney(cashAdvanceInterest(exampleAmount, EXAMPLE_APR, days), settings.home, locale)}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="note">{t('atm.interestNote')}</p>

      <p className="note">
        {t('atm.disclaimer', { date: ATM_GUIDE_CHECKED })}{' '}
        {sources.map((s, i) => (
          <span key={s.url}>
            {i > 0 && ' / '}
            <a className="source-link" href={s.url} target="_blank" rel="noopener noreferrer" title={s.title}>
              {s.title.split(' — ')[0]}
            </a>
          </span>
        ))}
      </p>
    </div>
  );
}
