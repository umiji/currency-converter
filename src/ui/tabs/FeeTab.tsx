// 両替のタブ（R-FEE、T-005、T-014、T-017。docs/tasks/T-017.md）。
// 上から: 受け取りたい通貨と額 → 持っている通貨（市場レートで要る額）→ 両替所の手数料比較 → 両替所以外。
// 手数料は「市場レートで替えた場合との差」を両替先の通貨で出す（src/core/exchangeCompare.ts）。両替元が違っても同じ物差しで比べられる。
// レートの追加と編集は、下から出る板（ShopSheet）で行う。
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { useI18n } from '../../i18n';
import { useApp } from '../../state/AppContext';
import { load, save } from '../../platform/storage';
import { validateFee, type FeeState, type Shop, type ShopRate } from '../../state/settings';
import { crossRate } from '../../core/rates';
import { currenciesOfCountry, currencyName } from '../../core/currencies';
import { isExpired } from '../../core/fee';
import { cardQuote, groupByShop, type FeeQuote, type RateRow } from '../../core/exchangeCompare';
import { formatMoney, formatPercent, formatRate } from '../../core/format';
import { parseKeypadNumber, parsePastedNumber } from '../../core/parse';
import { CurrencyPicker } from '../components/CurrencyPicker';
import { IconAtm, IconCard, IconChevronRight, IconPlus, IconWarn } from '../components/icons';
import { Alert, Sheet } from '../components/Sheet';
import { NumberInput } from '../components/NumberInput';
import { CurrencyMark } from '../components/CurrencyMark';
import { badgeTone, formAffixes, ShopSheet, type ShopSheetMode } from './ShopSheet';

export function readNumber(text: string, locale: string): number | undefined {
  if (text.trim() === '') return undefined;
  return parseKeypadNumber(text, locale) ?? parsePastedNumber(text, locale);
}

/** 持っている通貨の上限 */
const MAX_HOLDINGS = 20;

type Picking = { kind: 'to' } | { kind: 'holding'; code?: string };

export function FeeTab(): ReactElement {
  const { t, lang, locale } = useI18n();
  const { rates, settings, updateSettings, entitlements, converter, goTab, country } = useApp();
  // いる国の通貨。店頭の掲示はこの通貨で出ているとみなす（受け取りたい通貨の既定、板の既定の形と案内に使う）
  const here = country ?? settings.lastCountry;
  const localCurrency = here ? currenciesOfCountry(here)[0] : undefined;
  const [cardFeeOpen, setCardFeeOpen] = useState(false);
  // 一覧で左にスワイプして消すときの確認（T-016）
  const [confirmRate, setConfirmRate] = useState<{ shopId: string; rateId: string } | null>(null);
  const [state, setState] = useState<FeeState>(() => {
    const to = [localCurrency, ...converter.codes].find((c) => c !== undefined && c !== settings.home) ?? (settings.home === 'USD' ? 'EUR' : 'USD');
    return { to, want: '', holdings: [settings.home], shops: [] };
  });
  const [loaded, setLoaded] = useState(false);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [sheet, setSheet] = useState<ShopSheetMode | null>(null);
  const [sheetKey, setSheetKey] = useState(0);
  const [now] = useState(() => Date.now());
  const wantInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void load('fee', validateFee).then((s) => {
      // 7 日を過ぎたレートは、読み込んだときに消す。レートが無くなった両替所も消す（U-14）
      if (s) {
        const at = Date.now();
        const shops = s.shops.map((x) => ({ ...x, rates: x.rates.filter((r) => !isExpired(r.savedAt, at)) })).filter((x) => x.rates.length > 0);
        setState({ ...s, shops });
      }
      setLoaded(true);
    });
  }, []);
  useEffect(() => {
    if (loaded) void save('fee', state);
  }, [state, loaded]);

  const { to } = state;
  const table = rates.stored?.payload.rates;
  const want = readNumber(state.want, locale);
  const wantValue = want !== undefined && want > 0 ? want : undefined;
  const holdings = state.holdings.filter((c) => c !== to);

  // 両替先が同じレートを、両替所ごとにまとめる（U-13、T-014）。手数料の小さい順
  const parse = (text: string): number | undefined => readNumber(text, locale);
  const groups = groupByShop(state.shops, { to, want: wantValue, table, now, parse });
  const rateRows = groups.flatMap((g) => g.rows);
  // カード支払いは、両替所とは別のブロックに出す（T-012）。旅先の通貨で払う（両替先が自国通貨でない）ときだけ比べられる
  const cardEnabled = entitlements.isEnabled('fee.cardComparison');
  const showCard = cardEnabled && to !== settings.home && settings.cardFee >= 0;
  const card = showCard ? cardQuote(settings.cardFee, wantValue) : undefined;
  const homeRef = table ? crossRate(table, settings.home, to) : undefined;
  const cardPay = wantValue !== undefined && homeRef !== undefined ? (wantValue / homeRef) * (1 + settings.cardFee / 100) : undefined;
  // 「最良レート」は、両替所のレートとカード支払いを合わせて、2 つ以上を比べられるときだけ付ける。手数料のいちばん小さいもの
  const candidates = [...rateRows.filter((r) => r.quote).map((r) => ({ key: r.rate.id, fee: r.quote!.feePercent })), ...(card ? [{ key: 'card', fee: card.feePercent }] : [])];
  candidates.sort((a, b) => a.fee - b.fee);
  const bestKey = candidates.length > 1 ? candidates[0]!.key : undefined;
  const maxShops = Math.min(20, entitlements.limit('fee.maxComparisons'));
  const canAddShop = groups.length < maxShops;
  // 両替所のレートを先に入れ、受け取りたい額が空のままのときは、額を入れるよう促す（T-009）
  const needAmount = rateRows.length > 0 && wantValue === undefined;

  const sheetShop = sheet && sheet.kind !== 'newShop' ? state.shops.find((x) => x.id === sheet.shopId) : undefined;
  /** 両替元ごとの市場レートと、受け取りたい額（板の支払う額と手数料に使う） */
  const quote = (code: string): { refRate: number | undefined; want: number | undefined } => ({ refRate: table ? crossRate(table, code, to) : undefined, want: wantValue });
  const openSheet = (target: ShopSheetMode): void => {
    setSheetKey((k) => k + 1);
    setSheet(target);
  };
  const saveShop = (shop: Shop): void => {
    setState((s) => {
      // 両替所のレートの両替元は、持っている通貨にも足す（次から最初に選ばれる）
      const added = shop.rates.filter((r) => r.to === s.to).map((r) => r.from);
      const holdingsNext = [...s.holdings, ...added.filter((c, i) => !s.holdings.includes(c) && added.indexOf(c) === i)].slice(0, MAX_HOLDINGS);
      return {
        ...s,
        holdings: holdingsNext,
        shops: s.shops.some((x) => x.id === shop.id) ? s.shops.map((x) => (x.id === shop.id ? shop : x)) : [...s.shops, shop],
      };
    });
    setSheet(null);
  };
  // スワイプで消すときに確かめるレートと、その両替所
  const confirmShop = confirmRate ? state.shops.find((x) => x.id === confirmRate.shopId) : undefined;
  const confirmRateEntry = confirmShop?.rates.find((r) => r.id === confirmRate?.rateId);
  const confirmTarget = confirmShop && confirmRateEntry ? { shop: confirmShop, rate: confirmRateEntry } : undefined;
  const deleteShop = (shopId: string): void => {
    setState((s) => ({ ...s, shops: s.shops.filter((x) => x.id !== shopId) }));
    setSheet(null);
  };
  /** レートを 1 つ消す。両替所のレートが無くなったら、両替所も消す */
  const deleteRate = (shopId: string, rateId: string): void => {
    setState((s) => ({
      ...s,
      shops: s.shops.map((x) => (x.id === shopId ? { ...x, rates: x.rates.filter((r) => r.id !== rateId) } : x)).filter((x) => x.rates.length > 0),
    }));
    setSheet(null);
  };
  const removeHolding = (code: string): void => setState((s) => ({ ...s, holdings: s.holdings.filter((c) => c !== code) }));

  return (
    <div className="content">
      <h2 className="section-title section-title--first">{t('fee.wantTitle')}</h2>
      <div className="card">
        <button type="button" className="row row--button want-to" onClick={() => setPicking({ kind: 'to' })} data-testid="fee-to">
          <span className="want-to__label">{t('fee.pairTo')}</span>
          <CurrencyMark code={to} locale={locale} className="fx__symbol" />
          <span className="want-to__code">
            {to} <span className="want-to__name">{currencyName(to, lang)}</span>
          </span>
          <span className="chevron" aria-hidden>
            <IconChevronRight />
          </span>
        </button>
        <label className={`want-field${needAmount ? ' want-field--attention' : ''}`}>
          <span className="fx__field">
            <span className="fx__label">
              {t('fee.want')}
              {needAmount && <span className="tag tag--warn">{t('fee.wantEmpty')}</span>}
            </span>
            <NumberInput
              inputRef={wantInput}
              className="fx__input num"
              aria-label={`${t('fee.want')}（${to}）`}
              placeholder="0"
              locale={locale}
              value={state.want}
              onValueChange={(v) => setState((s) => ({ ...s, want: v }))}
              data-testid="fee-want"
            />
          </span>
          <span className="want-field__code">{to}</span>
        </label>
      </div>

      <h2 className="section-title">{t('fee.holdingsTitle')}</h2>
      <p className="note note--lead">{wantValue !== undefined ? t('fee.holdingsCaption', { amount: formatMoney(wantValue, to, locale) }) : t('fee.holdingsCaptionEmpty')}</p>
      <ul className="card list holdings" data-testid="fee-holdings">
        {holdings.map((code) => {
          const ref = table ? crossRate(table, code, to) : undefined;
          const need = ref !== undefined && wantValue !== undefined ? wantValue / ref : undefined;
          return (
            <li key={code}>
              <SwipeRow deleteLabel={t('common.remove', { name: code })} onDelete={() => removeHolding(code)} onOpen={() => setPicking({ kind: 'holding', code })} className="holding-row">
                <CurrencyMark code={code} locale={locale} className="fx__symbol" />
                <span className="row__main">
                  <span className="holding-row__code">
                    {code} <span className="holding-row__name">{currencyName(code, lang)}</span>
                  </span>
                  <span className="row__name num">{ref === undefined ? t('common.dash') : `1 ${code} = ${formatRate(ref, locale)} ${to}`}</span>
                </span>
                {need !== undefined && (
                  <span className="holding-row__need" data-testid={`fee-need-${code}`}>
                    <span className="holding-row__approx">{t('fee.approx')}</span>
                    <strong className="num">{formatMoney(need, code, locale)}</strong>
                  </span>
                )}
              </SwipeRow>
            </li>
          );
        })}
        {holdings.length < MAX_HOLDINGS && (
          <li>
            <button type="button" className="add-row add-row--sub" onClick={() => setPicking({ kind: 'holding' })} data-testid="fee-add-holding">
              <IconPlus />
              {t('fee.addCurrency')}
            </button>
          </li>
        )}
      </ul>

      <h2 className="section-title">{t('fee.compareTitle')}</h2>
      {groups.length === 0 ? (
        <>
          <div className="card">
            <button type="button" className="row row--button empty-row" onClick={() => openSheet({ kind: 'newShop' })}>
              <span className="plus-badge" aria-hidden>
                <IconPlus />
              </span>
              <span className="row__main">
                <span className="empty-row__title">{t('fee.emptyTitle')}</span>
                <span className="row__name">{t('fee.emptySub')}</span>
              </span>
            </button>
          </div>
          <p className="note">{t('fee.emptyHelp')}</p>
        </>
      ) : (
        <>
          <p className="note note--lead">{t('fee.compareCaption')}</p>
          {needAmount && (
            <div className="warn need-amount" role="status" data-testid="fee-need-amount">
              <IconWarn />
              <span className="need-amount__body">
                <strong>{t('fee.needAmountTitle')}</strong>
                <span>{t('fee.needAmountText')}</span>
                <button type="button" className="link-button" onClick={() => wantInput.current?.focus()}>
                  {t('fee.needAmountAction')}
                </button>
              </span>
            </div>
          )}
          <ul className="option-list" data-testid="fee-compare">
            {groups.map((group) => {
              const { shop } = group;
              const name = shop.name || t('fee.shopDefault', { n: shop.letter });
              const hasBest = group.rows.some((r) => r.rate.id === bestKey);
              const tooGood = group.rows.some((r) => r.quote && r.quote.feePercent < 0);
              const canAddRate = group.rows.length < 10;
              return (
                <li key={shop.id} className="shop-group-item">
                  <div className={`option-card shop-group${hasBest ? ' option-card--best' : ''}`} data-testid={`fee-shop-${shop.letter}`}>
                    <div className="shop-group__head">
                      <span className={`shop-badge shop-badge--${badgeTone(shop.letter)}`} aria-hidden>
                        {shop.letter}
                      </span>
                      <span className="shop-group__name">{name}</span>
                    </div>
                    <ul className="shop-group__rates">
                      {group.rows.map((row) => (
                        <li key={row.rate.id}>
                          <RateRowView
                            row={row}
                            isBest={row.rate.id === bestKey}
                            testId={`fee-row-${rateRows.indexOf(row)}`}
                            deleteLabel={t('common.remove', { name: `${name}（${row.rate.from} → ${row.rate.to}）` })}
                            onDelete={() => setConfirmRate({ shopId: shop.id, rateId: row.rate.id })}
                            onOpen={() => openSheet({ kind: 'edit', shopId: shop.id, focusRateId: row.rate.id })}
                          />
                        </li>
                      ))}
                    </ul>
                    {canAddRate && (
                      <button type="button" className="add-row add-row--sub" onClick={() => openSheet({ kind: 'edit', shopId: shop.id, addRate: true })} aria-label={`${name}: ${t('fee.addCurrency')}`}>
                        <IconPlus />
                        {t('fee.addCurrency')}
                      </button>
                    )}
                    {hasBest && <BestBadge label={t('fee.best')} />}
                  </div>
                  {tooGood && (
                    <p className="fee-legend" data-testid={`fee-legend-${shop.letter}`}>
                      <IconWarn />
                      <span>{t('fee.noFeeLegend')}</span>
                    </p>
                  )}
                </li>
              );
            })}
            {canAddShop && (
              <li className="option-card">
                <button type="button" className="add-row" onClick={() => openSheet({ kind: 'newShop' })}>
                  <span className="plus-badge" aria-hidden>
                    <IconPlus />
                  </span>
                  {t('fee.addShop')}
                </button>
              </li>
            )}
          </ul>
          <p className="note">{t('fee.footer')}</p>
        </>
      )}

      <h2 className="section-title">{t('fee.otherTitle')}</h2>
      <ul className="option-list" data-testid="fee-other">
        {card && (
          <li className={`option-card${bestKey === 'card' ? ' option-card--best' : ''}`}>
            <button type="button" className="row row--button shop-row" onClick={() => setCardFeeOpen(true)} data-testid="fee-card">
              <span className="shop-badge shop-badge--card" aria-hidden>
                <IconCard />
              </span>
              <span className="row__main">
                <span className="shop-row__name">{t('fee.card')}</span>
                <span className="row__name">{t('fee.cardSub', { pct: formatPercent(settings.cardFee, locale, 1) })}</span>
                {cardPay !== undefined && <span className="rate-row__pay num">{t('fee.pay', { amount: formatMoney(cardPay, settings.home, locale) })}</span>}
              </span>
              <FeeCell quote={card} to={to} best={bestKey === 'card'} testId="fee-card-result" />
              <span className="chevron" aria-hidden>
                <IconChevronRight />
              </span>
            </button>
            {bestKey === 'card' && <BestBadge label={t('fee.best')} />}
          </li>
        )}
        <li className="option-card">
          <button type="button" className="row row--button shop-row" onClick={() => goTab('atm')} data-testid="fee-atm">
            <span className="shop-badge shop-badge--atm" aria-hidden>
              <IconAtm />
            </span>
            <span className="row__main">
              <span className="shop-row__name">{t('fee.atm')}</span>
              <span className="row__name">{t('fee.atmSub')}</span>
            </span>
            <span className="chevron" aria-hidden>
              <IconChevronRight />
            </span>
          </button>
        </li>
      </ul>
      {cardEnabled && !showCard && <p className="note">{t('fee.cardOnlyHome')}</p>}
      <p className="note">{t('fee.disclaimer')}</p>

      <Alert
        open={confirmTarget !== undefined}
        title={confirmTarget ? t('fee.confirmDeleteRateTitle', { pair: `${confirmTarget.rate.from} → ${confirmTarget.rate.to}` }) : ''}
        text={
          confirmTarget
            ? t(confirmTarget.shop.rates.length <= 1 ? 'fee.confirmDeleteLastRateText' : 'fee.confirmDeleteRateText', { name: confirmTarget.shop.name || t('fee.shopDefault', { n: confirmTarget.shop.letter }) })
            : undefined
        }
        actions={[
          {
            label: t('fee.confirmDelete'),
            destructive: true,
            onClick: () => {
              if (confirmRate) deleteRate(confirmRate.shopId, confirmRate.rateId);
              setConfirmRate(null);
            },
          },
          { label: t('common.cancel'), primary: true, onClick: () => setConfirmRate(null) },
        ]}
        onClose={() => setConfirmRate(null)}
      />
      <CardFeeSheet
        open={cardFeeOpen}
        value={settings.cardFee}
        onSave={(cardFee) => {
          updateSettings({ cardFee });
          setCardFeeOpen(false);
        }}
        onClose={() => setCardFeeOpen(false)}
      />
      <ShopSheet
        key={sheetKey}
        open={sheet !== null}
        mode={sheet ?? { kind: 'newShop' }}
        to={to}
        holdings={holdings}
        home={settings.home}
        local={localCurrency}
        quote={quote}
        shop={sheetShop}
        // 記号は、いま出している両替所（両替先が同じもの）の中で重ならなければよい。ほかの両替先の記録は数えない
        usedLetters={groups.map((g) => g.shop.letter)}
        recent={converter.codes}
        onSave={saveShop}
        onDeleteShop={deleteShop}
        onClose={() => setSheet(null)}
      />
      <CurrencyPicker
        open={picking !== null}
        title={picking?.kind === 'to' ? t('fee.pairTo') : t('fee.holdingsTitle')}
        onClose={() => setPicking(null)}
        onPick={(code) => {
          setState((s) => {
            if (picking?.kind === 'to') return { ...s, to: code };
            if (picking?.kind === 'holding' && picking.code) return { ...s, holdings: s.holdings.map((c) => (c === picking.code ? code : c)).filter((c, i, a) => a.indexOf(c) === i) };
            return s.holdings.includes(code) ? s : { ...s, holdings: [...s.holdings, code] };
          });
          setPicking(null);
        }}
        recent={converter.codes}
        existing={picking?.kind === 'to' ? [to] : [to, ...holdings.filter((c) => c !== (picking?.kind === 'holding' ? picking.code : undefined))]}
      />
    </div>
  );
}

/** 「最良レート」の札。カードの緑の縁の右上に重ねる（T-012） */
function BestBadge({ label }: { label: string }): ReactElement {
  return (
    <span className="best-badge" data-testid="fee-best">
      {label}
    </span>
  );
}

interface FeeCellProps {
  quote: FeeQuote | undefined;
  to: string;
  testId?: string;
  /** 最良レートの行（手数料を緑で示す） */
  best?: boolean;
  /** 1 行に並べる（板の中の欄の下） */
  inline?: boolean;
}

/**
 * 手数料の欄（T-017 の案 A）。上に小さく「手数料」、大きく両替先の通貨の額、小さく %。
 * 受け取りたい額が無いときは % を大きく出す。市場レートより有利なら「なし」と、有利な分（○○ おトク）に、入力の確認の印を添える。
 */
export function FeeCell({ quote, to, testId, best, inline }: FeeCellProps): ReactElement {
  const { t, locale } = useI18n();
  const cls = `fee-cell${inline ? ' fee-cell--inline' : ''}`;
  if (!quote) {
    return (
      <span className={cls} data-testid={testId}>
        <span className="fee-cell__label">{t('fee.feeLabel')}</span>
        <span className="fee-cell__main">{t('common.dash')}</span>
      </span>
    );
  }
  const pct = formatPercent(Math.abs(quote.feePercent), locale, 1);
  if (quote.feePercent < 0) {
    const saving = quote.fee !== undefined ? formatMoney(-quote.fee, to, locale) : pct;
    return (
      <span className={`${cls} fee-cell--better`} data-testid={testId}>
        <span className="fee-cell__label">{t('fee.feeLabel')}</span>
        <span className="fee-cell__main">
          <span className="fee-cell__mark">
            <IconWarn title={t('fee.checkMark')} />
          </span>
          {t('fee.noFee')}
        </span>
        <span className="fee-cell__sub num">{t('fee.saving', { amount: saving })}</span>
      </span>
    );
  }
  return (
    <span className={`${cls}${best ? ' fee-cell--best' : ''}`} data-testid={testId}>
      <span className="fee-cell__label">{t('fee.feeLabel')}</span>
      <span className="fee-cell__main num">{quote.fee !== undefined ? formatMoney(quote.fee, to, locale) : pct}</span>
      {quote.fee !== undefined && <span className="fee-cell__sub num">{pct}</span>}
    </span>
  );
}

interface CardFeeSheetProps {
  open: boolean;
  value: number;
  onSave: (value: number) => void;
  onClose: () => void;
}

/** カード支払いの手数料率を変える板（T-012。この値はこの画面でしか使わないので、設定の画面から移した） */
function CardFeeSheet({ open, value, onSave, onClose }: CardFeeSheetProps): ReactElement {
  const { t, locale } = useI18n();
  const [text, setText] = useState(String(value));
  useEffect(() => {
    if (open) setText(formatPercentInput(value, locale));
  }, [open, value, locale]);
  const n = readNumber(text, locale);
  const valid = n !== undefined && n >= 0 && n <= 100;
  return (
    <Sheet open={open} title={t('fee.cardFeeTitle')} onClose={onClose} confirm={{ label: t('common.done'), disabled: !valid, onClick: () => valid && onSave(n) }}>
      <div className="card">
        <label className="form-row">
          <span>{t('fee.cardFeeLabel')}</span>
          <span className="pct-field">
            <input className="pct-field__input num" inputMode="decimal" autoComplete="off" data-autofocus value={text} onChange={(e) => setText(e.target.value.slice(0, 6))} />
            <span aria-hidden>%</span>
          </span>
        </label>
      </div>
      <p className="note">{t('fee.cardFeeHelp')}</p>
    </Sheet>
  );
}

function formatPercentInput(v: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2, useGrouping: false }).format(v);
}

interface RateRowViewProps {
  row: RateRow;
  isBest: boolean;
  testId: string;
  deleteLabel: string;
  onDelete: () => void;
  onOpen: () => void;
}

/** 両替所のカードの中の 1 行（1 つの通貨の組）。左に組・店頭のレート・支払う額、右に手数料 */
function RateRowView({ row, isBest, testId, deleteLabel, onDelete, onOpen }: RateRowViewProps): ReactElement {
  const { t, locale } = useI18n();
  const { rate, quote } = row;
  return (
    <SwipeRow deleteLabel={deleteLabel} onDelete={onDelete} onOpen={onOpen} testId={testId}>
      <span className="row__main">
        <span className="rate-row__pair">
          {rate.from} → {rate.to}
        </span>
        <span className="row__name num">{describeRate(rate, locale, t('fee.form.received', { from: rate.from, to: rate.to }))}</span>
        {quote?.pay !== undefined && <span className="rate-row__pay num">{t('fee.pay', { amount: formatMoney(quote.pay, rate.from, locale) })}</span>}
      </span>
      <FeeCell quote={quote} to={rate.to} best={isBest} />
      <span className="chevron" aria-hidden>
        <IconChevronRight />
      </span>
    </SwipeRow>
  );
}

/** 一覧の行の下の灰色の文字（店頭のレート） */
function describeRate(shop: ShopRate, locale: string, receivedLabel: string): string {
  const v = readNumber(shop.value, locale);
  if (v === undefined) return shop.value;
  if (shop.form === 'received') {
    const paid = shop.paid !== undefined ? readNumber(shop.paid, locale) : undefined;
    return `${receivedLabel}: ${paid !== undefined ? `${formatMoney(paid, shop.from, locale)} → ` : ''}${formatMoney(v, shop.to, locale)}`;
  }
  const { prefix, suffix } = formAffixes(shop.form, shop.from, shop.to);
  return `${prefix} ${formatRate(v, locale)} ${suffix}`;
}

const SWIPE_OPEN = -88;

interface SwipeRowProps {
  children: ReactNode;
  deleteLabel: string;
  onDelete: () => void;
  onOpen: () => void;
  className?: string;
  testId?: string;
}

/** 左にスワイプすると削除のボタンが出る行（iOS の一覧と同じ操作）。キーボードでは、行を押して開く板の中から削除する */
function SwipeRow({ children, deleteLabel, onDelete, onOpen, className = 'shop-row', testId }: SwipeRowProps): ReactElement {
  const [offset, setOffset] = useState(0);
  const drag = useRef<{ x: number; y: number; base: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const isOpen = offset !== 0;

  return (
    <div className="swipe" data-testid={testId}>
      <button type="button" className="swipe__delete" tabIndex={isOpen ? 0 : -1} aria-hidden={!isOpen} style={{ visibility: isOpen ? 'visible' : 'hidden' }} onClick={onDelete}>
        {deleteLabel}
      </button>
      <button
        type="button"
        className={`row row--button ${className} swipe__front`}
        style={{ transform: `translateX(${offset}px)` }}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY, base: offset, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (!d.moved) {
            if (Math.abs(dx) < 8) return;
            if (Math.abs(dy) > Math.abs(dx)) {
              drag.current = null; // 縦のスクロール
              return;
            }
            d.moved = true;
            e.currentTarget.setPointerCapture(e.pointerId);
          }
          setOffset(Math.min(0, Math.max(SWIPE_OPEN, d.base + dx)));
        }}
        onPointerUp={() => {
          const d = drag.current;
          drag.current = null;
          if (d?.moved) {
            suppressClick.current = true;
            setOffset((o) => (o < SWIPE_OPEN / 2 ? SWIPE_OPEN : 0));
          }
        }}
        onPointerCancel={() => {
          drag.current = null;
          setOffset(0);
        }}
        onClick={() => {
          if (suppressClick.current) {
            suppressClick.current = false;
            return;
          }
          if (isOpen) setOffset(0);
          else onOpen();
        }}
      >
        {children}
      </button>
    </div>
  );
}
