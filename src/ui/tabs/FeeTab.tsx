// 両替のタブ（R-FEE、T-005。docs/exchange-tab-redesign.md）。
// 上は見慣れた 1 対 1 の換算。下は両替所の記録の一覧（iOS の角の丸い一覧）で、受取額の多い順に並べる。
// 記録の追加と編集は、下から出る板（ShopSheet）で行う。
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { useI18n } from '../../i18n';
import { useApp } from '../../state/AppContext';
import { load, save } from '../../platform/storage';
import { validateFee, type FeeState, type ShopEntry } from '../../state/settings';
import { crossRate } from '../../core/rates';
import { cardResult, isExpired, rateFormResult, type FeeResult } from '../../core/fee';
import { formatAmount, formatMoney, formatPercent, formatRate } from '../../core/format';
import { parseKeypadNumber, parsePastedNumber } from '../../core/parse';
import { CurrencyPicker } from '../components/CurrencyPicker';
import { IconAtm, IconCard, IconChevronDown, IconChevronRight, IconConvert, IconPlus, IconWarn } from '../components/icons';
import { Sheet } from '../components/Sheet';
import { formatTime } from '../components/StatusChip';
import { CurrencyMark } from '../components/CurrencyMark';
import { badgeTone, formAffixes, ShopSheet, signedPercent } from './ShopSheet';

export function readNumber(text: string, locale: string): number | undefined {
  if (text.trim() === '') return undefined;
  return parseKeypadNumber(text, locale) ?? parsePastedNumber(text, locale);
}

type SheetTarget = { kind: 'add' } | { kind: 'edit'; id: string };

interface Row {
  key: string;
  shop?: ShopEntry;
  result?: FeeResult;
}

export function FeeTab(): ReactElement {
  const { t, locale } = useI18n();
  const { rates, settings, updateSettings, entitlements, converter, goTab } = useApp();
  const [cardFeeOpen, setCardFeeOpen] = useState(false);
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
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const [sheetKey, setSheetKey] = useState(0);
  const [now] = useState(() => Date.now());
  const giveInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void load('fee', validateFee).then((s) => {
      // 7 日を過ぎた記録は、読み込んだときに消す（U-14）
      if (s) setState({ ...s, shops: s.shops.filter((x) => !isExpired(x.savedAt, Date.now())) });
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

  // この通貨の組（向きを含む）の記録だけを出す（U-13）
  const pairShops = state.shops.filter((s) => s.from === from && s.to === to && !isExpired(s.savedAt, now));
  const rows: Row[] = pairShops.map((shop) => {
    const v = readNumber(shop.value, locale);
    const result = give !== undefined && ref !== undefined && v !== undefined ? rateFormResult(give, ref, shop.form, v) : undefined;
    return { key: shop.id, shop, result };
  });
  // カード支払いは、両替所とは別のブロックに出す（T-012）。自国通貨から両替するときだけ比べられる
  const cardEnabled = entitlements.isEnabled('fee.cardComparison');
  const showCard = cardEnabled && from === settings.home && settings.cardFee >= 0;
  const cardRow: Row | undefined = showCard ? { key: 'card', result: give !== undefined && ref !== undefined ? cardResult(give, ref, settings.cardFee) : undefined } : undefined;
  // 受取額の多い順（R-FEE-06）。まだ計算できない行は後ろに、元の順で
  const byReceived = (a: Row, b: Row): number => (b.result?.received ?? -Infinity) - (a.result?.received ?? -Infinity);
  const sorted = [...rows].sort(byReceived);
  // 「最良レート」は、両替所とカード支払いを合わせて、2 つ以上を比べられるときだけ付ける
  const withResult = [...rows, ...(cardRow ? [cardRow] : [])].filter((r) => r.result).sort(byReceived);
  const bestKey = withResult.length > 1 ? withResult[0]!.key : undefined;
  const canAdd = pairShops.length < Math.min(20, entitlements.limit('fee.maxComparisons'));
  // 両替所のレートを先に入れ、両替する金額が空のままのときは、金額を入れるよう促す（T-009）
  const needAmount = pairShops.length > 0 && giveText.trim() === '';

  const editing = sheet?.kind === 'edit' ? state.shops.find((s) => s.id === sheet.id) : undefined;
  const openSheet = (target: SheetTarget): void => {
    setSheetKey((k) => k + 1);
    setSheet(target);
  };
  const saveShop = (entry: ShopEntry): void => {
    setState((s) => ({ ...s, shops: s.shops.some((x) => x.id === entry.id) ? s.shops.map((x) => (x.id === entry.id ? entry : x)) : [...s.shops, entry] }));
    setSheet(null);
  };
  const deleteShop = (id: string): void => {
    setState((s) => ({ ...s, shops: s.shops.filter((x) => x.id !== id) }));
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
            <input
              ref={giveInput}
              className="fx__input num"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              value={giveText}
              onChange={(e) => setState((s) => ({ ...s, base: 'give', give: e.target.value.slice(0, 20) }))}
            />
          </label>
          {currencyButton(from, 'from')}
        </div>
        <div className="fx__row">
          <label className="fx__field">
            <span className="fx__label">{t('fee.reference')}</span>
            <input
              className="fx__input num"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              value={receiveText}
              onChange={(e) => setState((s) => ({ ...s, base: 'receive', receive: e.target.value.slice(0, 20) }))}
            />
          </label>
          {currencyButton(to, 'to')}
        </div>
        <button type="button" className="fx__swap" aria-label={t('fee.swap')} onClick={() => setState((s) => ({ ...s, from: s.to, to: s.from }))}>
          <IconConvert />
        </button>
      </div>

      <h2 className="section-title">{t('fee.compareTitle')}</h2>
      {pairShops.length === 0 ? (
        <>
          <div className="card">
            <button type="button" className="row row--button empty-row" onClick={() => openSheet({ kind: 'add' })}>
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
            {sorted.map((row, i) => {
              const shop = row.shop!;
              const name = shop.name || t('fee.shopDefault', { n: shop.letter });
              return (
                <li key={row.key} className={`option-card${row.key === bestKey ? ' option-card--best' : ''}`}>
                  <SwipeRow deleteLabel={t('common.remove', { name })} onDelete={() => deleteShop(shop.id)} onOpen={() => openSheet({ kind: 'edit', id: shop.id })}>
                    <span className={`shop-badge shop-badge--${badgeTone(shop.letter)}`} aria-hidden>
                      {shop.letter}
                    </span>
                    <span className="row__main">
                      <span className="shop-row__name">{name}</span>
                      <span className="row__name num">{describeRate(shop, locale, t('fee.form.received', { from, to }))}</span>
                    </span>
                    <ResultCell result={row.result} to={to} locale={locale} testId={`fee-row-${i}`} dash={t('common.dash')} />
                    <span className="chevron" aria-hidden>
                      <IconChevronRight />
                    </span>
                  </SwipeRow>
                  {row.key === bestKey && <BestBadge label={t('fee.best')} />}
                </li>
              );
            })}
            {canAdd && (
              <li className="option-card">
                <button type="button" className="add-row" onClick={() => openSheet({ kind: 'add' })}>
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
        from={from}
        to={to}
        home={settings.home}
        refRate={ref}
        give={give}
        entry={editing}
        usedLetters={pairShops.map((s) => s.letter)}
        onSave={saveShop}
        onDelete={deleteShop}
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

/** 一覧の行の下の灰色の文字（店頭のレート） */
function describeRate(shop: ShopEntry, locale: string, receivedLabel: string): string {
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
}

function ResultCell({ result, to, locale, testId, dash }: ResultCellProps): ReactElement {
  if (!result) {
    return (
      <span className="shop-row__result" data-testid={testId}>
        <span className="shop-row__amount">{dash}</span>
      </span>
    );
  }
  return (
    <span className="shop-row__result" data-testid={testId}>
      <span className="shop-row__amount num">{formatMoney(result.received, to, locale)}</span>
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
