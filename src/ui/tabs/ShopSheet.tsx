// 両替所を追加・編集する、下から出る板（T-005、T-014、T-015、T-017）。
// 上から: 名前 → 両替する通貨ごとのレート（両替元 → 両替先・店頭のレート・表示形式・案内・支払う額と手数料）→ 通貨の追加 → 削除。
// 表示形式の ⓘ で、組と市場レートに合わせた例を出す板（FormHelpSheet）を開く。
import { useState, type ReactElement } from 'react';
import { useI18n, type MessageKey } from '../../i18n';
import { boardColumn, defaultForm, nextLetter, RATE_FORMS, suggestForm, type RateForm } from '../../core/fee';
import { impliedRate, quoteFor } from '../../core/exchangeCompare';
import { formatMoney, formatRate } from '../../core/format';
import type { Shop, ShopRate } from '../../state/settings';
import { currencyName } from '../../core/currencies';
import { CurrencyMark } from '../components/CurrencyMark';
import { CurrencyPicker } from '../components/CurrencyPicker';
import { Alert, Sheet } from '../components/Sheet';
import { NumberInput } from '../components/NumberInput';
import { IconCheck, IconChevronRight, IconInfo, IconMinusCircle, IconPlus, IconUpDown } from '../components/icons';
import { FeeCell, readNumber } from './FeeTab';

let idSeq = 0;
const newId = (): string => `s${Date.now().toString(36)}${(idSeq++).toString(36)}`;

/** 形ごとの、欄の左右の文字 */
export function formAffixes(form: RateForm, from: string, to: string): { prefix: string; suffix: string } {
  switch (form) {
    case 'perFrom':
      return { prefix: `1 ${from} =`, suffix: to };
    case 'perTo':
      return { prefix: `1 ${to} =`, suffix: from };
    case 'per100From':
      return { prefix: `100 ${from} =`, suffix: to };
    case 'per100To':
      return { prefix: `100 ${to} =`, suffix: from };
    case 'received':
      return { prefix: '', suffix: to };
  }
}

/** 形ごとの読み方の例（「1 USD = ○○ JPY」）。案内と、表示形式のヘルプに使う */
export function formExample(form: RateForm, from: string, to: string): string {
  const { prefix, suffix } = formAffixes(form === 'received' ? 'perFrom' : form, from, to);
  return `${prefix} ○○ ${suffix}`;
}

/** 市場レートなら、その形でいくつになるか（欄の例の数字に使い、桁の目安にしてもらう） */
function marketValue(form: RateForm, ref: number, paid: number | undefined): number | undefined {
  switch (form) {
    case 'perFrom':
      return ref;
    case 'perTo':
      return 1 / ref;
    case 'per100From':
      return ref * 100;
    case 'per100To':
      return 100 / ref;
    case 'received':
      return paid === undefined ? undefined : paid * ref;
  }
}

/** 板の使い方。新しい両替所を足す・両替所を直す（T-014、T-015）。focusRateId のレートの欄に最初の入力の位置を置く。addRate なら空の通貨を 1 つ足して開く */
export type ShopSheetMode = { kind: 'newShop' } | { kind: 'edit'; shopId: string; focusRateId?: string; addRate?: boolean };

interface ShopSheetProps {
  open: boolean;
  mode: ShopSheetMode;
  /** 両替先（両替のタブの「受け取りたい通貨」） */
  to: string;
  /** 持っている通貨。新しい通貨の欄は、ここから順に選ぶ */
  holdings: readonly string[];
  home: string;
  /** いる国の通貨（店頭の掲示の通貨とみなす。分からなければ undefined） */
  local: string | undefined;
  /** 両替元ごとの市場レート（1 from あたり何 to か）と、受け取りたい額（両替先の通貨） */
  quote: (from: string) => { refRate: number | undefined; want: number | undefined };
  /** 直す両替所（新しい両替所のときは undefined） */
  shop: Shop | undefined;
  usedLetters: readonly string[];
  recent: readonly string[];
  onSave: (shop: Shop) => void;
  onDeleteShop: (shopId: string) => void;
  onClose: () => void;
}

/** 板の中の 1 つの通貨のレート（保存する前の下書き） */
interface Draft {
  id: string;
  from: string;
  form: RateForm;
  value: string;
  /** 「受け取った金額」の形のときの、支払った額（両替元の通貨） */
  paid: string;
}

export function ShopSheet({ open, mode, to, holdings, home, local, quote, shop, usedLetters, recent, onSave, onDeleteShop, onClose }: ShopSheetProps): ReactElement {
  const { t, locale } = useI18n();
  const letter = shop?.letter ?? nextLetter(usedLetters);
  const defaultName = t('fee.shopDefault', { n: letter });

  /** 新しい通貨の候補: 持っている通貨 → 自国通貨 → 米ドル → ユーロ → 最近の通貨の順に、まだ無いもの */
  const nextFrom = (taken: readonly string[]): string => [...holdings, home, 'USD', 'EUR', ...recent].find((c) => c !== to && !taken.includes(c)) ?? (to === 'USD' ? 'EUR' : 'USD');
  const newDraft = (taken: readonly string[]): Draft => {
    const from = nextFrom(taken);
    return { id: newId(), from, form: defaultForm(from, to, home, local), value: '', paid: '' };
  };

  const [name, setName] = useState(shop?.name ?? '');
  const [drafts, setDrafts] = useState<Draft[]>(() => {
    const own = (shop?.rates ?? []).filter((r) => r.to === to).map((r) => ({ id: r.id, from: r.from, form: r.form, value: r.value, paid: r.paid ?? '' }));
    if (own.length === 0) return [newDraft([])];
    return mode.kind === 'edit' && mode.addRate ? [...own, newDraft(own.map((d) => d.from))] : own;
  });
  // 最初に入力の位置を置くレート: 指定があればそれ、足して開いたなら足した通貨、それ以外は最初の通貨
  const [focusId] = useState(() => (mode.kind === 'edit' && mode.focusRateId ? mode.focusRateId : mode.kind === 'edit' && mode.addRate ? drafts[drafts.length - 1]!.id : drafts[0]!.id));
  const [picking, setPicking] = useState<string | null>(null);
  // 表示形式のヘルプを開いている欄
  const [helpId, setHelpId] = useState<string | null>(null);
  // 消す前の確認（T-016）。通貨の欄か、両替所そのもの
  const [confirm, setConfirm] = useState<{ kind: 'rate'; id: string } | { kind: 'shop' } | null>(null);

  const update = (id: string, patch: Partial<Draft>): void => setDrafts((ds) => ds.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  const remove = (id: string): void => setDrafts((ds) => ds.filter((d) => d.id !== id));
  const add = (): void => setDrafts((ds) => [...ds, newDraft(ds.map((d) => d.from))]);

  // 入れかけの欄（空でない）がすべて正しく、1 つ以上入っていれば保存できる。空の欄は保存しない
  const checks: DraftCheck[] = drafts.map((d, i) => {
    const v = readNumber(d.value, locale);
    const paid = d.form === 'received' ? readNumber(d.paid, locale) : undefined;
    const empty = d.value.trim() === '' && (d.form !== 'received' || d.paid.trim() === '');
    const duplicate = drafts.some((o, j) => j < i && o.from === d.from);
    const same = d.from === to;
    const implied = v === undefined ? undefined : impliedRate(d.form, v, paid);
    const valid = implied !== undefined && !duplicate && !same;
    return { draft: d, v, paid, implied, empty, duplicate, same, valid };
  });
  const canSave = checks.some((c) => c.valid) && checks.every((c) => c.valid || (c.empty && !c.duplicate && !c.same));

  const save = (): void => {
    if (!canSave) return;
    const now = Date.now();
    const kept: ShopRate[] = checks
      .filter((c) => c.valid)
      .map(({ draft: d }) => {
        const before = shop?.rates.find((r) => r.id === d.id);
        const paid = d.form === 'received' ? d.paid.trim() : undefined;
        const changed = !before || before.from !== d.from || before.form !== d.form || before.value !== d.value.trim() || (before.paid ?? undefined) !== paid;
        const rate: ShopRate = { id: d.id, from: d.from, to, form: d.form, value: d.value.trim(), savedAt: changed ? now : before.savedAt };
        if (paid !== undefined) rate.paid = paid;
        return rate;
      });
    // 両替先がほかの通貨のレート（この画面に出していないもの）は、そのまま残す
    const others = (shop?.rates ?? []).filter((r) => r.to !== to);
    onSave({ id: shop?.id ?? newId(), letter, name: name.trim(), rates: [...others, ...kept] });
  };

  const pickingDraft = drafts.find((d) => d.id === picking);
  const helpDraft = drafts.find((d) => d.id === helpId);
  const title = mode.kind === 'newShop' ? t('fee.addShop') : t('fee.editShop');

  return (
    <Sheet open={open} title={title} onClose={onClose} confirm={{ label: mode.kind === 'newShop' ? t('fee.add') : t('common.done'), onClick: save, disabled: !canSave }}>
      {/* 上から: 名前 → 両替する通貨ごとのレート（この画面でまとめて足せる） → 両替所の削除（T-015） */}
      <h3 className="section-title">{t('fee.nameTitle')}</h3>
      <div className="card">
        <label className="name-row">
          <span className={`shop-badge shop-badge--${badgeTone(letter)}`} aria-hidden>
            {letter}
          </span>
          <input className="name-row__input" aria-label={t('fee.shopName')} placeholder={defaultName} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
      </div>
      <p className="note">{t('fee.nameHint', { name: defaultName })}</p>

      <h3 className="section-title">{t('fee.shopRate')}</h3>
      {checks.map((c, i) => (
        <RateDraftCard
          key={c.draft.id}
          index={i}
          check={c}
          to={to}
          home={home}
          local={local}
          quote={quote}
          autoFocus={c.draft.id === focusId}
          canRemove={drafts.length > 1}
          onChange={(patch) => update(c.draft.id, patch)}
          onPickFrom={() => setPicking(c.draft.id)}
          onHelp={() => setHelpId(c.draft.id)}
          onRemove={() => {
            // 何も入れていない、まだ保存していない欄は、確かめずに消す
            const saved = shop?.rates.some((r) => r.id === c.draft.id);
            if (!saved && c.empty) remove(c.draft.id);
            else setConfirm({ kind: 'rate', id: c.draft.id });
          }}
          onEnter={save}
        />
      ))}
      {drafts.length < 10 && (
        <div className="card">
          <button type="button" className="add-row" onClick={add} data-testid="shop-add-currency">
            <span className="plus-badge" aria-hidden>
              <IconPlus />
            </span>
            {t('fee.addCurrency')}
          </button>
        </div>
      )}
      <p className="note">{t('fee.addCurrencyHint')}</p>

      {shop && mode.kind === 'edit' && (
        <div className="card">
          <button type="button" className="add-row add-row--danger" onClick={() => setConfirm({ kind: 'shop' })}>
            {t('fee.delete')}
          </button>
        </div>
      )}

      <Alert
        open={confirm !== null}
        title={
          confirm?.kind === 'shop'
            ? t('fee.confirmDeleteShopTitle', { name: shop?.name || defaultName })
            : t('fee.confirmDeleteRateTitle', { pair: `${drafts.find((d) => d.id === confirm?.id)?.from ?? ''} → ${to}` })
        }
        text={confirm?.kind === 'shop' ? t('fee.confirmDeleteShopText', { count: shop?.rates.length ?? 0 }) : t('fee.confirmDeleteDraftText')}
        actions={[
          {
            label: t('fee.confirmDelete'),
            destructive: true,
            onClick: () => {
              if (confirm?.kind === 'shop' && shop) onDeleteShop(shop.id);
              else if (confirm?.kind === 'rate') remove(confirm.id);
              setConfirm(null);
            },
          },
          { label: t('common.cancel'), primary: true, onClick: () => setConfirm(null) },
        ]}
        onClose={() => setConfirm(null)}
      />

      <FormHelpSheet
        open={helpDraft !== undefined}
        from={helpDraft?.from ?? ''}
        to={to}
        home={home}
        local={local}
        form={helpDraft?.form ?? 'perFrom'}
        refRate={helpDraft ? quote(helpDraft.from).refRate : undefined}
        want={helpDraft ? quote(helpDraft.from).want : undefined}
        onPick={(form) => {
          if (helpDraft) update(helpDraft.id, { form });
          setHelpId(null);
        }}
        onClose={() => setHelpId(null)}
      />

      <CurrencyPicker
        open={picking !== null}
        title={t('fee.pairFrom')}
        onClose={() => setPicking(null)}
        onPick={(code) => {
          // 値をまだ入れていなければ、その組の既定の形に合わせる
          if (pickingDraft) update(pickingDraft.id, { from: code, ...(pickingDraft.value.trim() === '' ? { form: defaultForm(code, to, home, local) } : {}) });
          setPicking(null);
        }}
        recent={recent}
        existing={drafts.filter((d) => d.id !== picking).map((d) => d.from)}
      />
    </Sheet>
  );
}

interface DraftCheck {
  draft: Draft;
  v: number | undefined;
  paid: number | undefined;
  /** 店頭の値から出した、1 両替元あたり何両替先か */
  implied: number | undefined;
  empty: boolean;
  duplicate: boolean;
  same: boolean;
  valid: boolean;
}

interface RateDraftCardProps {
  index: number;
  check: DraftCheck;
  to: string;
  home: string;
  local: string | undefined;
  quote: (from: string) => { refRate: number | undefined; want: number | undefined };
  autoFocus: boolean;
  canRemove: boolean;
  onChange: (patch: Partial<Draft>) => void;
  onPickFrom: () => void;
  onHelp: () => void;
  onRemove: () => void;
  onEnter: () => void;
}

/** 1 つの通貨のレートの欄（両替元 → 両替先、店頭のレート、表示形式、案内、支払う額と手数料） */
function RateDraftCard({ index, check, to, home, local, quote, autoFocus, canRemove, onChange, onPickFrom, onHelp, onRemove, onEnter }: RateDraftCardProps): ReactElement {
  const { t, lang, locale } = useI18n();
  const { draft, v, paid, implied, duplicate, same } = check;
  const { from, form, value } = draft;
  const pair = `${from} → ${to}`;
  const { refRate, want } = quote(from);
  const suggestion = refRate !== undefined && v !== undefined ? suggestForm(form, v, refRate) : undefined;
  // 形の取り違えが疑われる間は、桁外れの手数料を出さない
  const result = implied !== undefined && refRate !== undefined && !suggestion && !same ? quoteFor(implied, refRate, want) : undefined;
  const { prefix, suffix } = formAffixes(form, from, to);
  const market = refRate === undefined ? undefined : marketValue(form, refRate, paid);
  const formLabel = (f: RateForm): string => t(`fee.form.${f}` as MessageKey, { from, to });

  const column = boardColumn(from, to, home, local);
  const example = formExample(form, from, to);
  const hint = form === 'received' ? t('fee.hintReceived') : t(column.side === 'buy' ? 'fee.hintBuy' : 'fee.hintSell', { code: column.code, example });
  const enter = (e: React.KeyboardEvent): void => {
    if (e.key === 'Enter') onEnter();
  };

  return (
    <div className="card rate-draft" data-testid={`rate-draft-${index}`}>
      <div className="rate-draft__head">
        <button type="button" className="row row--button pair-row" onClick={onPickFrom} aria-label={`${t('fee.pairFrom')}: ${currencyName(from, lang)}`} data-testid="shop-from">
          <CurrencyMark code={from} locale={locale} className="fx__symbol" />
          <span className="row__main">
            <span className="pair-row__label">
              {t('fee.pairFrom')} → {t('fee.pairTo')}
            </span>
            <span className="pair-row__code">{pair}</span>
          </span>
          <IconChevronRight />
        </button>
        {canRemove && (
          <button type="button" className="icon-btn rate-draft__remove" aria-label={t('fee.deleteRate', { pair })} onClick={onRemove}>
            <IconMinusCircle />
          </button>
        )}
      </div>
      {form === 'received' && (
        <label className="rate-field rate-field--sub">
          <span className="rate-field__affix">{t('fee.paid')}</span>
          <NumberInput
            className="rate-field__input"
            aria-label={`${t('fee.paid')}（${from}）`}
            placeholder="0"
            locale={locale}
            value={draft.paid}
            onValueChange={(next) => onChange({ paid: next })}
            onKeyDown={enter}
          />
          <span className="rate-field__affix">{from}</span>
        </label>
      )}
      <label className="rate-field">
        <span className="rate-field__affix">{form === 'received' ? t('fee.receivedAmount') : prefix}</span>
        <NumberInput
          className="rate-field__input"
          data-autofocus={autoFocus ? true : undefined}
          aria-label={`${t('fee.shopRate')}（${pair}）`}
          placeholder={market === undefined ? '0' : formatRate(market, locale)}
          locale={locale}
          value={value}
          onValueChange={(next) => onChange({ value: next })}
          onKeyDown={enter}
        />
        <span className="rate-field__affix">{suffix}</span>
      </label>
      <div className="form-row">
        <span className="form-row__label">
          {t('fee.form')}
          <button type="button" className="icon-btn info-btn" aria-label={t('fee.formHelp')} onClick={onHelp}>
            <IconInfo />
          </button>
        </span>
        <span className="form-row__picker">
          <select className="form-row__select" aria-label={`${t('fee.form')}（${pair}）`} value={form} onChange={(e) => onChange({ form: e.target.value as RateForm })}>
            {RATE_FORMS.map((f) => (
              <option key={f} value={f}>
                {formLabel(f)}
              </option>
            ))}
          </select>
          <IconUpDown />
        </span>
      </div>
      <div className="rate-draft__foot" aria-live="polite">
        {duplicate ? (
          <p className="warn" role="alert">
            {t('fee.pairDuplicate', { code: from })}
          </p>
        ) : same ? (
          <p className="warn" role="alert">
            {t('fee.pairSame')}
          </p>
        ) : suggestion ? (
          <p className="warn" role="alert">
            {t('fee.suggest', { form: formLabel(suggestion) })}{' '}
            <button type="button" className="link-button" onClick={() => onChange({ form: suggestion })}>
              {t('fee.suggestApply')}
            </button>
          </p>
        ) : (
          <p className="rate-draft__hint">{hint}</p>
        )}
        {result && (
          <div className="rate-draft__result">
            <span className="rate-draft__pay num">
              {result.pay !== undefined && want !== undefined ? t('fee.payFor', { want: formatMoney(want, to, locale), pay: formatMoney(result.pay, from, locale) }) : null}
            </span>
            <FeeCell quote={result} to={to} inline testId="fee-preview" />
          </div>
        )}
      </div>
    </div>
  );
}

interface FormHelpSheetProps {
  open: boolean;
  from: string;
  to: string;
  home: string;
  local: string | undefined;
  /** 今選んでいる形（印を付ける） */
  form: RateForm;
  refRate: number | undefined;
  want: number | undefined;
  onPick: (form: RateForm) => void;
  onClose: () => void;
}

/**
 * 表示形式の選び方（T-017）。例は組と市場レートに合わせて出す（米ドルと円に決め打ちしない）。
 * 店頭の表は「掲示の通貨」で外貨 1 単位の値を出すことが多いので、外貨（boardColumn の code）を軸に例を作る。
 */
function FormHelpSheet({ open, from, to, home, local, form, refRate, want, onPick, onClose }: FormHelpSheetProps): ReactElement {
  const { t, locale } = useI18n();
  const foreign = from === '' ? to : boardColumn(from, to, home, local).code;
  const board = foreign === from ? to : from;
  /** 1 外貨あたりの掲示の通貨 */
  const perForeign = refRate === undefined ? undefined : foreign === from ? refRate : 1 / refRate;
  // 例の数字は 4 桁まで（店頭の表に近い見た目にする）
  const num = (n: number | undefined): string => (n === undefined ? '' : new Intl.NumberFormat(locale, { maximumSignificantDigits: 4 }).format(n));
  // 1 単位の値が小さいほうの通貨を 100 単位でまとめる（例: 100 JPY = 0.63 USD、100 KRW = 11 JPY）
  const smallIsBoard = perForeign === undefined || perForeign >= 1;
  const small = smallIsBoard ? board : foreign;
  const per100 = perForeign === undefined ? undefined : smallIsBoard ? 100 / perForeign : 100 * perForeign;
  const formOf = (unit: string, hundred: boolean): RateForm => (unit === from ? (hundred ? 'per100From' : 'perFrom') : hundred ? 'per100To' : 'perTo');
  const receipt = want ?? (refRate === undefined ? undefined : refRate * 100);

  const items: { form: RateForm; sample: string; desc: string }[] = [
    { form: formOf(foreign, false), sample: `${foreign} ${num(perForeign)}`, desc: t('fee.formHelpPerUnit', { unit: foreign, other: board }) },
    { form: formOf(board, false), sample: `${foreign} ${num(perForeign === undefined ? undefined : 1 / perForeign)}`, desc: t('fee.formHelpPerUnit', { unit: board, other: foreign }) },
    { form: formOf(small, true), sample: `100 ${small} ${num(per100)}`, desc: t('fee.formHelpPer100') },
    { form: 'received', sample: `${t('fee.formHelpReceipt')} ${receipt === undefined ? '' : formatMoney(receipt, to, locale)}`, desc: t('fee.formHelpReceived') },
  ];

  return (
    <Sheet open={open} title={t('fee.formHelp')} onClose={onClose}>
      <p className="note note--lead">{t('fee.formHelpIntro')}</p>
      <ul className="card list form-help" data-testid="form-help">
        {items.map((it) => (
          <li key={it.form}>
            <button type="button" className="row row--button form-help__row" onClick={() => onPick(it.form)} aria-pressed={it.form === form}>
              <span className="row__main">
                <span className="form-help__sample num">{it.sample.trim()}</span>
                <span className="form-help__desc">{it.desc}</span>
                <span className="form-help__form">→ {t(`fee.form.${it.form}` as MessageKey, { from, to })}</span>
              </span>
              <span className="form-help__check" aria-hidden>
                {it.form === form && <IconCheck />}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="note">{t('fee.formHelpOutro', { example: formExample('perFrom', foreign, board) })}</p>
    </Sheet>
  );
}

/** 丸い印の色の番号（A から順に 6 色を回す） */
export function badgeTone(letter: string): number {
  const c = letter.charCodeAt(0) - 65;
  return c >= 0 && c < 26 ? c % 6 : 0;
}
