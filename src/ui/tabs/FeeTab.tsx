// 両替のタブ（R-FEE、T-005、T-014。docs/exchange-tab-redesign.md）。
// 上は見慣れた 1 対 1 の換算。下は両替所ごとのカードで、受け取る通貨が同じレート（JPY→VND、USD→VND など）を並べる。
// 両替元の通貨が違うレートは、両替する金額と同じ価値を両替したとして比べる（src/core/shopCompare.ts）。
// レートの追加と編集は、下から出る板（ShopSheet）で行う。
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { useI18n } from '../../i18n';
import { useApp } from '../../state/AppContext';
import { load, save } from '../../platform/storage';
import { validateFee, type FeeState, type Shop, type ShopRate } from '../../state/settings';
import { crossRate } from '../../core/rates';
import { currenciesOfCountry } from '../../core/currencies';
import { cardResult, isExpired, type FeeResult } from '../../core/fee';
import { groupByShop, type RateRow } from '../../core/shopCompare';
import { formatAmount, formatMoney, formatPercent, formatRate } from '../../core/format';
import { parseKeypadNumber, parsePastedNumber } from '../../core/parse';
import { CurrencyPicker } from '../components/CurrencyPicker';
import { IconAtm, IconCard, IconChevronDown, IconChevronRight, IconConvert, IconPlus, IconWarn } from '../components/icons';
import { Alert, Sheet } from '../components/Sheet';
import { NumberInput } from '../components/NumberInput';
import { formatTime } from '../components/StatusChip';
import { CurrencyMark } from '../components/CurrencyMark';
import { badgeTone, formAffixes, ShopSheet, signedPercent, type ShopSheetMode } from './ShopSheet';

export function readNumber(text: string, locale: string): number | undefined {
  if (text.trim() === '') return undefined;
  return parseKeypadNumber(text, locale) ?? parsePastedNumber(text, locale);
}

interface Row {
  key: string;
  result?: FeeResult;
}

export function FeeTab(): ReactElement {
  const { t, locale } = useI18n();
  const { rates, settings, updateSettings, entitlements, converter, goTab, country } = useApp();
  const [cardFeeOpen, setCardFeeOpen] = useState(false);
  // 一覧で左にスワイプして消すときの確認（T-016）
  const [confirmRate, setConfirmRate] = useState<{ shopId: string; rateId: string } | null>(null);
  const [state, setState] = useState<FeeState>(() => ({
    from: settings.home,
    to: converter.codes.find((c) => c !== settings.home) ?? 'USD',
    base: 'give',
    give: '',
    receive: '',
    shops: [],
  }));
  const [loaded, setLoaded] = useState(false);
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);
  const [sheet, setSheet] = useState<ShopSheetMode | null>(null);
  const [sheetKey, setSheetKey] = useState(0);
  const [now] = useState(() => Date.now());
  const giveInput = useRef<HTMLInputElement>(null);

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

  const { from, to } = state;
  const table = rates.stored?.payload.rates;
  const ref = table ? crossRate(table, from, to) : undefined;

  // どちらの欄を基準にしているかで、もう一方を計算する（D2）
  const typedGive = readNumber(state.give, locale);
  const typedReceive = readNumber(state.receive, locale);
  const give = state.base === 'give' ? typedGive : typedReceive !== undefined && ref !== undefined ? typedReceive / ref : undefined;
  const receive = give !== undefined && ref !== undefined ? give * ref : undefined;
  const giveText = state.base === 'give' ? state.give : give !== undefined ? formatAmount(give, from, locale) : '';
  const receiveText = state.base === 'receive' ? state.receive : receive !== undefined ? formatAmount(receive, to, locale) : '';

  // 受け取る通貨が同じレートを、両替所ごとにまとめる（U-13、T-014）
  const parse = (text: string): number | undefined => readNumber(text, locale);
  const groups = groupByShop(state.shops, { from, to, give, table, now, parse });
  const rateRows = groups.flatMap((g) => g.rows);
  const rows: Row[] = rateRows.map((r) => ({ key: r.rate.id, result: r.result }));
  // カード支払いは、両替所とは別のブロックに出す（T-012）。自国通貨から両替するときだけ比べられる
  const cardEnabled = entitlements.isEnabled('fee.cardComparison');
  const showCard = cardEnabled && from === settings.home && settings.cardFee >= 0;
  const cardRow: Row | undefined = showCard ? { key: 'card', result: give !== undefined && ref !== undefined ? cardResult(give, ref, settings.cardFee) : undefined } : undefined;
  // 「最良レート」は、両替所のレートとカード支払いを合わせて、2 つ以上を比べられるときだけ付ける
  const byReceived = (a: Row, b: Row): number => (b.result?.received ?? -Infinity) - (a.result?.received ?? -Infinity);
  const withResult = [...rows, ...(cardRow ? [cardRow] : [])].filter((r) => r.result).sort(byReceived);
  const bestKey = withResult.length > 1 ? withResult[0]!.key : undefined;
  const maxShops = Math.min(20, entitlements.limit('fee.maxComparisons'));
  const canAddShop = groups.length < maxShops;
  // 両替所のレートを先に入れ、両替する金額が空のままのときは、金額を入れるよう促す（T-009）
  const needAmount = rateRows.length > 0 && giveText.trim() === '';

  // いる国の通貨。店頭の掲示はこの通貨で出ているとみなす（板の既定の形と、見る欄の案内に使う）
  const here = country ?? settings.lastCountry;
  const localCurrency = here ? currenciesOfCountry(here)[0] : undefined;
  const sheetShop = sheet && sheet.kind !== 'newShop' ? state.shops.find((x) => x.id === sheet.shopId) : undefined;
  /** 両替元ごとの市場レートと、両替する金額と同じ価値の額（板の受取額のプレビューに使う） */
  const quote = (code: string): { refRate: number | undefined; give: number | undefined } => {
    if (!table) return { refRate: undefined, give: undefined };
    const conv = code === from ? 1 : crossRate(table, from, code);
    return { refRate: crossRate(table, code, to), give: give !== undefined && conv !== undefined ? give * conv : undefined };
  };
  const openSheet = (target: ShopSheetMode): void => {
    setSheetKey((k) => k + 1);
    setSheet(target);
  };
  const saveShop = (shop: Shop): void => {
    setState((s) => ({ ...s, shops: s.shops.some((x) => x.id === shop.id) ? s.shops.map((x) => (x.id === shop.id ? shop : x)) : [...s.shops, shop] }));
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

  const rateLine =
    ref !== undefined && rates.stored
      ? t('fee.rateLine', { from, to, rate: formatRate(ref, locale), time: formatTime(rates.stored.payload.dataAt, locale, now) })
      : undefined;

  const currencyButton = (code: string, which: 'from' | 'to'): ReactNode => {
    return (
      <button type="button" className="fx__currency" onClick={() => setPicking(which)}>
        <CurrencyMark code={code} locale={locale} className="fx__symbol" />
        {code}
        <IconChevronDown />
      </button>
    );
  };

  return (
    <div className="content">
      {rateLine && <p className="fx-rateline num">{rateLine}</p>}

      <div className="card fx">
        <div className={`fx__row${needAmount ? ' fx__row--attention' : ''}`}>
          <label className="fx__field">
            <span className="fx__label">
              {t('fee.give')}
              {needAmount && <span className="tag tag--warn">{t('fee.giveEmpty')}</span>}
            </span>
            <NumberInput
              inputRef={giveInput}
              className="fx__input num"
              placeholder="0"
              locale={locale}
              value={giveText}
              onValueChange={(v) => setState((s) => ({ ...s, base: 'give', give: v }))}
            />
          </label>
          {currencyButton(from, 'from')}
        </div>
        <div className="fx__row">
          <label className="fx__field">
            <span className="fx__label">{t('fee.reference')}</span>
            <NumberInput
              className="fx__input num"
              placeholder="0"
              locale={locale}
              value={receiveText}
              onValueChange={(v) => setState((s) => ({ ...s, base: 'receive', receive: v }))}
            />
          </label>
          {currencyButton(to, 'to')}
        </div>
        <button type="button" className="fx__swap" aria-label={t('fee.swap')} onClick={() => setState((s) => ({ ...s, from: s.to, to: s.from }))}>
          <IconConvert />
        </button>
      </div>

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
          {needAmount && (
            <div className="warn need-amount" role="status" data-testid="fee-need-amount">
              <IconWarn />
              <span className="need-amount__body">
                <strong>{t('fee.needAmountTitle')}</strong>
                <span>{t('fee.needAmountText')}</span>
                <button type="button" className="link-button" onClick={() => giveInput.current?.focus()}>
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
              const canAddRate = group.rows.length < 10;
              return (
                <li key={shop.id} className={`option-card shop-group${hasBest ? ' option-card--best' : ''}`} data-testid={`fee-shop-${shop.letter}`}>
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
                          from={from}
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
        {cardRow && (
          <li className={`option-card${bestKey === 'card' ? ' option-card--best' : ''}`}>
            <button type="button" className="row row--button shop-row" onClick={() => setCardFeeOpen(true)} data-testid="fee-card">
              <span className="shop-badge shop-badge--card" aria-hidden>
                <IconCard />
              </span>
              <span className="row__main">
                <span className="shop-row__name">{t('fee.card')}</span>
                <span className="row__name">{t('fee.cardSub', { pct: formatPercent(settings.cardFee, locale, 1) })}</span>
              </span>
              <ResultCell result={cardRow.result} to={to} locale={locale} testId="fee-card-result" dash={t('common.dash')} />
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
        compareFrom={from}
        home={settings.home}
        local={localCurrency}
        quote={quote}
        shop={sheetShop}
        usedLetters={state.shops.map((x) => x.letter)}
        recent={converter.codes}
        onSave={saveShop}
        onDeleteShop={deleteShop}
        onClose={() => setSheet(null)}
      />
      <CurrencyPicker
        open={picking !== null}
        title={t('picker.title')}
        onClose={() => setPicking(null)}
        onPick={(code) => {
          setState((s) => (picking === 'from' ? { ...s, from: code } : { ...s, to: code }));
          setPicking(null);
        }}
        recent={converter.codes}
        existing={[from, to]}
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
  /** 上の組の from。両替元が違うレートには「〜相当」を添える */
  from: string;
  isBest: boolean;
  testId: string;
  deleteLabel: string;
  onDelete: () => void;
  onOpen: () => void;
}

/** 両替所のカードの中の 1 行（1 つの通貨の組）。左に出す通貨の印、中央に組とレート、右に受取額と % */
function RateRowView({ row, from, isBest, testId, deleteLabel, onDelete, onOpen }: RateRowViewProps): ReactElement {
  const { t, locale } = useI18n();
  const { rate, amountIn, result } = row;
  return (
    <SwipeRow deleteLabel={deleteLabel} onDelete={onDelete} onOpen={onOpen}>
      <CurrencyMark code={rate.from} locale={locale} className="fx__symbol" />
      <span className="row__main">
        <span className="rate-row__pair">
          {rate.from} → {rate.to}
        </span>
        <span className="row__name num">{describeRate(rate, locale, t('fee.form.received', { from: rate.from, to: rate.to }))}</span>
        {rate.from !== from && amountIn !== undefined && <span className="row__name num">{t('fee.equiv', { amount: formatMoney(amountIn, rate.from, locale) })}</span>}
      </span>
      <ResultCell result={result} to={rate.to} locale={locale} testId={testId} dash={t('common.dash')} best={isBest} />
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
  if (shop.form === 'received') return `${receivedLabel}: ${formatMoney(v, shop.to, locale)}`;
  const { prefix, suffix } = formAffixes(shop.form, shop.from, shop.to);
  return `${prefix} ${formatRate(v, locale)} ${suffix}`;
}

interface ResultCellProps {
  result: FeeResult | undefined;
  to: string;
  locale: string;
  testId: string;
  dash: string;
  /** 最良レートの行（受取額を緑で示す） */
  best?: boolean;
}

function ResultCell({ result, to, locale, testId, dash, best }: ResultCellProps): ReactElement {
  if (!result) {
    return (
      <span className="shop-row__result" data-testid={testId}>
        <span className="shop-row__amount">{dash}</span>
      </span>
    );
  }
  return (
    <span className="shop-row__result" data-testid={testId}>
      <span className={`shop-row__amount num${best ? ' shop-row__amount--best' : ''}`}>{formatMoney(result.received, to, locale)}</span>
      <span className={`shop-row__pct num ${result.lossPercent > 0 ? 'bad' : 'good'}`}>{signedPercent(result.lossPercent, locale, 1)}</span>
    </span>
  );
}

const SWIPE_OPEN = -88;

interface SwipeRowProps {
  children: ReactNode;
  deleteLabel: string;
  onDelete: () => void;
  onOpen: () => void;
}

/** 左にスワイプすると削除のボタンが出る行（iOS の一覧と同じ操作）。キーボードでは、行を押して開く板の中から削除する */
function SwipeRow({ children, deleteLabel, onDelete, onOpen }: SwipeRowProps): ReactElement {
  const [offset, setOffset] = useState(0);
  const drag = useRef<{ x: number; y: number; base: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const isOpen = offset !== 0;

  return (
    <div className="swipe">
      <button type="button" className="swipe__delete" tabIndex={isOpen ? 0 : -1} aria-hidden={!isOpen} style={{ visibility: isOpen ? 'visible' : 'hidden' }} onClick={onDelete}>
        {deleteLabel}
      </button>
      <button
        type="button"
        className="row row--button shop-row swipe__front"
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
