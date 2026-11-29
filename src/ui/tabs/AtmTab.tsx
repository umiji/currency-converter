// 海外キャッシングのページ（T-010、T-011。データは src/data/atmGuide.ts）。
// 上から: 国の行（押すと国を選ぶ画面） → その国の情報（ラベルで出し方を変える） → 仕組み → かかるお金 → 出発前の準備
// → ATM の手順 → 損しやすい点 → 利息の例 → 出典。手順と損しやすい点はどの国でも同じなので、常に出す。
import { useState, type ReactElement } from 'react';
import { useI18n, type Lang, type MessageKey } from '../../i18n';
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
  atmGuideFor,
  cashAdvanceInterest,
  type GuideItem,
  type GuideLabel,
  type GuideSource,
  type Text,
} from '../../data/atmGuide';
import { IconCheck, IconChevronRight, IconWarn } from '../components/icons';
import { CountryPicker } from './CountryPicker';

function pick(text: Text, lang: Lang): string {
  return text[lang];
}

/** 国を選ぶ画面と国の行の下に出す、ラベルの説明 */
const LABEL_KEY: Record<GuideLabel, MessageKey> = {
  special: 'atm.label.special',
  general: 'atm.label.general',
  noInfo: 'atm.label.noInfo',
};

export function AtmTab(): ReactElement {
  const { t, lang, locale } = useI18n();
  const { country: detected, settings } = useApp();
  const [chosen, setChosen] = useState<string>();
  const [picking, setPicking] = useState(false);
  const country = chosen ?? detected ?? settings.lastCountry ?? 'US';
  const name = countryName(country, lang);
  const { label, guide } = atmGuideFor(country);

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

  // 利息の例。自国通貨で、切りのよい額（円なら 10 万円、桁の大きい通貨は 100 万、それ以外は 1,000）
  const exampleAmount = settings.home === 'JPY' ? 100000 : settings.home === 'KRW' || settings.home === 'VND' || settings.home === 'IDR' ? 1000000 : 1000;
  const sources: GuideSource[] = [ATM_SOURCES.visa, ATM_SOURCES.jcb, ATM_SOURCES.saison, ...(guide ? [ATM_SOURCES[guide.src]] : [])];

  // ラベルごとの見出しと、その下の案内の文
  const heading = label === 'special' ? t('atm.specialTitle', { name }) : t('atm.countryTitle', { name });
  const regionNote = guide?.name && guide.countries.length > 1 ? t('atm.regionShared', { region: pick(guide.name, lang) }) : undefined;

  return (
    <div className="content atm">
      <div className="card">
        <button type="button" className="row row--button country-row" onClick={() => setPicking(true)} aria-label={`${t('tip.selectCountry')}: ${name}`}>
          <span className="flag" aria-hidden>
            {flagEmoji(country)}
          </span>
          <span className="row__main">
            <span className="country-row__name">{name}</span>
            <span className="row__name">{t(LABEL_KEY[label])}</span>
          </span>
          <span className="chevron" aria-hidden>
            <IconChevronRight />
          </span>
        </button>
      </div>

      <section aria-labelledby="atm-country-title" data-testid="atm-country" data-label={label}>
        <h2 id="atm-country-title" className="section-title">
          {heading}
        </h2>
        {guide && (guide.facts.length > 0 || guide.tips.length > 0) && (
          <div className="card region-card" data-testid="atm-region">
            {guide.facts.length > 0 && (
              <dl className="region-facts">
                {guide.facts.map((f) => (
                  <div key={f.label.en} className="region-fact">
                    <dt>{pick(f.label, lang)}</dt>
                    <dd>{pick(f.value, lang)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {guide.tips.length > 0 && (
              <ul className="guide-list">
                {guide.tips.map((tip) => (
                  <li key={tip.title.en} className={`guide-item${tip.emphasis ? ` guide-item--${tip.emphasis}` : ''}`}>
                    <span className="guide-item__mark" aria-hidden>
                      {tip.emphasis ? <IconWarn /> : <IconCheck />}
                    </span>
                    {itemBody(tip)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {regionNote && <p className="note">{regionNote}</p>}
        <p className={label === 'noInfo' ? 'warn' : 'note'}>{t(`atm.after.${label}` as MessageKey, { name })}</p>
      </section>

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
      <CountryPicker
        open={picking}
        current={country}
        here={detected}
        subtitle={(c) => t(LABEL_KEY[atmGuideFor(c).label])}
        onPick={(c) => {
          setChosen(c);
          setPicking(false);
        }}
        onClose={() => setPicking(false)}
      />
    </div>
  );
}
