// 海外キャッシングのページ（T-010〜T-012。データは src/data/atmGuide.ts）。
// Apple の HIG に合わせ、詳しい内容は必要になるまで隠す（折りたたみ = DisclosureGroup に当たる）。
// 上: 共通の内容を折りたたんだ 1 つの一覧（とは・かかるお金と利息の計算・出発前・引き出し手順・注意するポイント）。
// 下: 国別の情報。検索の欄で国を探し、選んだ国の情報をラベル（special・general・noInfo）に応じて出す。
// 色は札だけに使い、本文は白い面に黒と灰色の文字で、文字の大きさと太さで階層を示す。
import { useMemo, useState, type ReactElement, type ReactNode } from 'react';
import { useI18n, type Lang, type MessageKey } from '../../i18n';
import { useApp } from '../../state/AppContext';
import { countryName, flagEmoji, searchCountries } from '../../core/currencies';
import { formatMoney } from '../../core/format';
import {
  ATM_ABOUT,
  ATM_COSTS,
  ATM_GUIDE_CHECKED,
  ATM_PITFALLS,
  ATM_PRECHECK_NOTE,
  ATM_PRECHECKS,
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
import { IconAtm, IconChecklist, IconChevronRight, IconCoins, IconInfo, IconSearch, IconWarn } from '../components/icons';
import { readNumber } from './FeeTab';
import { NumberInput } from '../components/NumberInput';

function pick(text: Text, lang: Lang): string {
  return text[lang];
}

/** 国の一覧の行の下に出す、ラベルの説明 */
const LABEL_KEY: Record<GuideLabel, MessageKey> = {
  special: 'atm.label.special',
  general: 'atm.label.general',
  noInfo: 'atm.label.noInfo',
};

const MAX_RESULTS = 8;

export function AtmTab(): ReactElement {
  const { t, lang } = useI18n();
  const { country: detected, settings } = useApp();
  const [chosen, setChosen] = useState<string>();
  const [query, setQuery] = useState('');
  const country = chosen ?? detected ?? settings.lastCountry;
  const results = useMemo(() => (query.trim() === '' ? [] : searchCountries(query, lang).slice(0, MAX_RESULTS)), [query, lang]);

  const badge = (item: GuideItem): ReactNode =>
    item.emphasis ? <span className={`gi__badge gi__badge--${item.emphasis}`}>{item.emphasis === 'danger' ? t('atm.danger') : t('atm.warn')}</span> : null;

  /** 1 件の説明。札は右上に固定し、その下に本文を置く（文の長さで札の位置がずれないように） */
  const guideItem = (item: GuideItem, lead?: ReactNode): ReactElement => (
    <li key={item.title.en} className={`gi${lead ? ' gi--lead' : ''}`}>
      {lead && (
        <span className="gi__lead" aria-hidden>
          {lead}
        </span>
      )}
      <span className="gi__title">{pick(item.title, lang)}</span>
      {badge(item)}
      {item.body && <span className="gi__text">{pick(item.body, lang)}</span>}
    </li>
  );

  const sources: GuideSource[] = [ATM_SOURCES.visa, ATM_SOURCES.jcb, ATM_SOURCES.saison];
  const info = country ? atmGuideFor(country) : undefined;
  if (info?.guide) sources.push(ATM_SOURCES[info.guide.src]);

  return (
    <div className="content atm">
      <p className="atm-lead">{t('atm.lead')}</p>

      <h2 className="section-title">{t('atm.basicsTitle')}</h2>
      <div className="card disclosure-group" data-testid="atm-basics">
        <Disclosure icon={<IconInfo />} tone={0} title={t('atm.aboutTitle')} summary={t('atm.aboutSummary')}>
          <ul className="gi-list">{ATM_ABOUT.map((item) => guideItem(item))}</ul>
        </Disclosure>

        <Disclosure icon={<IconCoins />} tone={3} title={t('atm.costsTitle')} summary={t('atm.costsSummary')}>
          <ul className="gi-list">{ATM_COSTS.map((item) => guideItem(item))}</ul>
          <InterestCalculator />
        </Disclosure>

        <Disclosure icon={<IconChecklist />} tone={1} title={t('atm.prepTitle')} summary={t('atm.prepSummary')}>
          <ul className="gi-list gi-list--checks">
            {ATM_PREP.map((text) => (
              <li key={text.en} className="gi gi--check">
                <span className="gi__check" aria-hidden />
                <span className="gi__title gi__title--plain">{pick(text, lang)}</span>
              </li>
            ))}
          </ul>
        </Disclosure>

        <Disclosure icon={<IconAtm />} tone={2} title={t('atm.stepsTitle')} summary={t('atm.stepsSummary')} testId="atm-steps-toggle">
          <ol className="gi-list" data-testid="atm-steps">
            {ATM_STEPS.map((item, i) => guideItem(item, i + 1))}
          </ol>
        </Disclosure>

        <Disclosure icon={<IconWarn />} tone={4} title={t('atm.pitfallsTitle')} summary={t('atm.pitfallsSummary')} testId="atm-pitfalls-toggle">
          <ul className="gi-list" data-testid="atm-pitfalls">
            {ATM_PITFALLS.map((item) => guideItem(item))}
          </ul>
          <h3 className="disclosure__subtitle">{t('atm.precheckTitle')}</h3>
          <ul className="gi-list gi-list--checks" data-testid="atm-prechecks">
            {ATM_PRECHECKS.map((text) => (
              <li key={text.en} className="gi gi--check">
                <span className="gi__check" aria-hidden />
                <span className="gi__title gi__title--plain">{pick(text, lang)}</span>
              </li>
            ))}
          </ul>
          <p className="disclosure__note">{pick(ATM_PRECHECK_NOTE, lang)}</p>
        </Disclosure>
      </div>

      <h2 className="section-title">{t('atm.countryCheckTitle')}</h2>
      <div className="search search--inline">
        <IconSearch />
        <label htmlFor="atm-country-search" className="sr-only">
          {t('tip.searchCountry')}
        </label>
        <input
          id="atm-country-search"
          className="search__input"
          type="search"
          inputMode="search"
          autoComplete="off"
          placeholder={t('tip.searchCountry')}
          value={query}
          onChange={(e) => setQuery(e.target.value.slice(0, 40))}
        />
      </div>

      {query.trim() !== '' ? (
        results.length === 0 ? (
          <p className="note">{t('tip.noneFound')}</p>
        ) : (
          <ul className="list card" data-testid="atm-results">
            {results.map((c) => (
              <li key={c}>
                <button
                  type="button"
                  className="row row--button country-row"
                  onClick={() => {
                    setChosen(c);
                    setQuery('');
                  }}
                >
                  <span className="flag" aria-hidden>
                    {flagEmoji(c)}
                  </span>
                  <span className="row__main">
                    <span className="country-row__name">{countryName(c, lang)}</span>
                    <span className="row__name">{t(LABEL_KEY[atmGuideFor(c).label])}</span>
                  </span>
                  <span className="chevron" aria-hidden>
                    <IconChevronRight />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : country && info ? (
        renderCountryInfo(country, info.label, info.guide)
      ) : (
        <p className="note">{t('atm.searchHint')}</p>
      )}

      <p className="note atm-sources">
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

  /** 選んだ国の情報（ラベルで出し方を変える。noInfo は見出しと案内の文だけ） */
  function renderCountryInfo(c: string, label: GuideLabel, guide: ReturnType<typeof atmGuideFor>['guide']): ReactElement {
    const name = countryName(c, lang);
    const regionNote = guide?.name && guide.countries.length > 1 ? t('atm.regionShared', { region: pick(guide.name, lang) }) : undefined;
    return (
      <section className="card country-info" data-testid="atm-country" data-label={label} aria-labelledby="atm-country-title">
        <div className="country-info__head">
          <span className="flag" aria-hidden>
            {flagEmoji(c)}
          </span>
          <h3 id="atm-country-title" className="country-info__title">
            {t('atm.countryTitle', { name })}
          </h3>
        </div>
        <p className="country-info__lead">{t(`atm.after.${label}` as MessageKey, { name })}</p>
        {guide && guide.facts.length > 0 && (
          <dl className="facts" data-testid="atm-region">
            {guide.facts.map((f) => (
              <div key={f.label.en} className="facts__row">
                <dt>{pick(f.label, lang)}</dt>
                <dd>{pick(f.value, lang)}</dd>
              </div>
            ))}
          </dl>
        )}
        {guide && guide.tips.length > 0 && <ul className="gi-list gi-list--boxed">{guide.tips.map((tip) => guideItem(tip))}</ul>}
        {regionNote && <p className="country-info__foot">{regionNote}</p>}
      </section>
    );
  }
}

interface DisclosureProps {
  icon: ReactElement;
  /** 印の色（tokens.css の --color-shop-N） */
  tone: number;
  title: string;
  summary: string;
  children: ReactNode;
  testId?: string;
}

/** 折りたたみの 1 行（HTML の details。キーボードと読み上げで、開閉の状態が伝わる） */
function Disclosure({ icon, tone, title, summary, children, testId }: DisclosureProps): ReactElement {
  return (
    <details className="disclosure">
      <summary className="disclosure__summary" data-testid={testId}>
        <span className={`disclosure__icon shop-badge--${tone}`} aria-hidden>
          {icon}
        </span>
        <span className="disclosure__text">
          <span className="disclosure__title">{title}</span>
          <span className="disclosure__summary-text">{summary}</span>
        </span>
        <span className="disclosure__chevron" aria-hidden>
          <IconChevronRight />
        </span>
      </summary>
      <div className="disclosure__body">{children}</div>
    </details>
  );
}

/** 利息の計算（借りる額・返済までの日数・年利から、日割りの利息を出す） */
function InterestCalculator(): ReactElement {
  const { t, locale } = useI18n();
  const { settings } = useApp();
  const home = settings.home;
  const initialAmount = home === 'JPY' ? '100000' : home === 'KRW' || home === 'VND' || home === 'IDR' ? '1000000' : '1000';
  const [amount, setAmount] = useState(initialAmount);
  const [days, setDays] = useState(String(EXAMPLE_DAYS));
  const [apr, setApr] = useState(String(EXAMPLE_APR));
  const a = readNumber(amount, locale);
  const d = readNumber(days, locale);
  const r = readNumber(apr, locale);
  const valid = a !== undefined && a >= 0 && d !== undefined && d >= 0 && r !== undefined && r >= 0 && r <= 100;
  const interest = valid ? cashAdvanceInterest(a, r, Math.floor(d)) : undefined;

  return (
    <div className="calc-box" data-testid="atm-interest">
      <h3 className="disclosure__subtitle">{t('atm.interestTitle')}</h3>
      <div className="calc-box__fields">
        <label className="form-row">
          <span>{t('atm.interestAmount')}</span>
          <span className="pct-field">
            <NumberInput className="calc-box__input num" aria-label={`${t('atm.interestAmount')} (${home})`} locale={locale} value={amount} onValueChange={setAmount} />
            <span aria-hidden>{home}</span>
          </span>
        </label>
        <label className="form-row">
          <span>{t('atm.interestDaysLabel')}</span>
          <span className="pct-field">
            <input className="pct-field__input num" inputMode="numeric" autoComplete="off" value={days} onChange={(e) => setDays(e.target.value.slice(0, 4))} />
            <span aria-hidden>{t('atm.daysUnit')}</span>
          </span>
        </label>
        <label className="form-row">
          <span>{t('atm.interestApr')}</span>
          <span className="pct-field">
            <input className="pct-field__input num" inputMode="decimal" autoComplete="off" value={apr} onChange={(e) => setApr(e.target.value.slice(0, 5))} />
            <span aria-hidden>%</span>
          </span>
        </label>
        <div className="form-row calc-box__result" aria-live="polite">
          <span>{t('atm.interestResult')}</span>
          <strong className="num" data-testid="atm-interest-result">
            {interest !== undefined ? formatMoney(interest, home, locale) : t('common.dash')}
          </strong>
        </div>
      </div>
      <p className="disclosure__note">{t('atm.interestNote')}</p>
    </div>
  );
}
