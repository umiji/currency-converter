// 両替所を追加・編集する、下から出る板（T-005、T-014、T-015）。
// 上から: 名前 → 両替する通貨ごとのレート（両替元・店頭のレート・表示形式・受取額）。通貨はこの板の中でまとめて足せる。
import { useState, type ReactElement } from 'react';
import { useI18n, type MessageKey } from '../../i18n';
import { boardColumn, defaultForm, nextLetter, RATE_FORMS, rateFormResult, suggestForm, type RateForm } from '../../core/fee';
import { formatMoney, formatPercent, formatRate } from '../../core/format';
import type { Shop, ShopRate } from '../../state/settings';
import { currencyName } from '../../core/currencies';
import { CurrencyMark } from '../components/CurrencyMark';
import { CurrencyPicker } from '../components/CurrencyPicker';
import { Alert, Sheet } from '../components/Sheet';
import { NumberInput } from '../components/NumberInput';
import { IconChevronRight, IconMinusCircle, IconPlus, IconUpDown } from '../components/icons';
import { readNumber } from './FeeTab';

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

/** 市場レートなら、その形でいくつになるか（欄の例の数字に使い、桁の目安にしてもらう） */
function marketValue(form: RateForm, ref: number, give: number | undefined): number | undefined {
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
      return give === undefined ? undefined : give * ref;
  }
}

/** 市場レートとの差を、符号付きで出す（色だけに頼らない。U-08） */
export function signedPercent(lossPercent: number, locale: string, digits: number): string {
  const abs = formatPercent(Math.abs(lossPercent), locale, digits);
  return lossPercent > 0 ? `−${abs}` : `+${abs}`;
}

/** 板の使い方。新しい両替所を足す・両替所を直す（T-014、T-015）。focusRateId のレートの欄に最初の入力の位置を置く。addRate なら空の通貨を 1 つ足して開く */
export type ShopSheetMode = { kind: 'newShop' } | { kind: 'edit'; shopId: string; focusRateId?: string; addRate?: boolean };

interface ShopSheetProps {
  open: boolean;
  mode: ShopSheetMode;
  /** 両替先（両替のタブの上の組の to） */
  to: string;
  /** 両替のタブの上の組の from。「受け取った金額」の形は、両替元がこれと同じときだけ使える */
  compareFrom: string;
  home: string;
  /** いる国の通貨（店頭の掲示の通貨とみなす。分からなければ undefined） */
  local: string | undefined;
  /** 両替元ごとの、市場レート（1 from あたり何 to か）と、両替する金額と同じ価値の額 */
  quote: (from: string) => { refRate: number | undefined; give: number | undefined };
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
}

export function ShopSheet({ open, mode, to, compareFrom, home, local, quote, shop, usedLetters, recent, onSave, onDeleteShop, onClose }: ShopSheetProps): ReactElement {
  const { t, locale } = useI18n();
  const letter = shop?.letter ?? nextLetter(usedLetters);
  const defaultName = t('fee.shopDefault', { n: letter });

  /** 新しい通貨の候補: 上の組の from → 自国通貨 → 米ドル → ユーロ → 最近の通貨の順に、まだ無いもの */
  const nextFrom = (taken: readonly string[]): string => [compareFrom, home, 'USD', 'EUR', ...recent].find((c) => c !== to && !taken.includes(c)) ?? compareFrom;
  const newDraft = (taken: readonly string[]): Draft => {
    const from = nextFrom(taken);
    return { id: newId(), from, form: defaultForm(from, to, home, local), value: '' };
  };

  const [name, setName] = useState(shop?.name ?? '');
  const [drafts, setDrafts] = useState<Draft[]>(() => {
    const own = (shop?.rates ?? []).filter((r) => r.to === to).map((r) => ({ id: r.id, from: r.from, form: r.form, value: r.value }));
    if (own.length === 0) return [newDraft([])];
    return mode.kind === 'edit' && mode.addRate ? [...own, newDraft(own.map((d) => d.from))] : own;
  });
  // 最初に入力の位置を置くレート: 指定があればそれ、足して開いたなら足した通貨、それ以外は最初の通貨
  const [focusId] = useState(() => (mode.kind === 'edit' && mode.focusRateId ? mode.focusRateId : mode.kind === 'edit' && mode.addRate ? drafts[drafts.length - 1]!.id : drafts[0]!.id));
  const [picking, setPicking] = useState<string | null>(null);
  // 消す前の確認（T-016）。通貨の欄か、両替所そのもの
  const [confirm, setConfirm] = useState<{ kind: 'rate'; id: string } | { kind: 'shop' } | null>(null);

  const update = (id: string, patch: Partial<Draft>): void => setDrafts((ds) => ds.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  const remove = (id: string): void => setDrafts((ds) => ds.filter((d) => d.id !== id));
  const add = (): void => setDrafts((ds) => [...ds, newDraft(ds.map((d) => d.from))]);

  // 入れかけの欄（空でない）がすべて正しく、1 つ以上入っていれば保存できる。空の欄は保存しない
  const checks = drafts.map((d) => {
    const v = readNumber(d.value, locale);
    const empty = d.value.trim() === '';
    const duplicate = drafts.some((o) => o.id !== d.id && o.from === d.from && drafts.indexOf(o) < drafts.indexOf(d));
    const same = d.from === to;
    const valid = v !== undefined && (d.form === 'received' ? v >= 0 : v > 0) && !duplicate && !same;
    return { draft: d, v, empty, duplicate, same, valid };
  });
  const canSave = checks.some((c) => c.valid) && checks.every((c) => c.valid || (c.empty && !c.duplicate && !c.same));

  const save = (): void => {
    if (!canSave) return;
    const now = Date.now();
    const kept: ShopRate[] = checks.filter((c) => c.valid).map(({ draft: d }) => {
      const before = shop?.rates.find((r) => r.id === d.id);
      const changed = !before || before.from !== d.from || before.form !== d.form || before.value !== d.value.trim();
      return { id: d.id, from: d.from, to, form: d.form, value: d.value.trim(), savedAt: changed ? now : before.savedAt };
    });
    // 両替先がほかの通貨のレート（この画面に出していないもの）は、そのまま残す
    const others = (shop?.rates ?? []).filter((r) => r.to !== to);
    onSave({ id: shop?.id ?? newId(), letter, name: name.trim(), rates: [...others, ...kept] });
  };

  const pickingDraft = drafts.find((d) => d.id === picking);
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
          compareFrom={compareFrom}
          home={home}
          local={local}
          quote={quote}
          autoFocus={c.draft.id === focusId}
          canRemove={drafts.length > 1}
          onChange={(patch) => update(c.draft.id, patch)}
          onPickFrom={() => setPicking(c.draft.id)}
          onRemove={() => {
            // 何も入れていない、まだ保存していない欄は、確かめずに消す
            const saved = shop?.rates.some((r) => r.id === c.draft.id);
            if (!saved && c.draft.value.trim() === '') remove(c.draft.id);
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

      <CurrencyPicker
        open={picking !== null}
        title={t('fee.pairFrom')}
        onClose={() => setPicking(null)}
        onPick={(code) => {
          if (pickingDraft) {
            // 値をまだ入れていなければ、その組の既定の形に合わせる。形が使えなくなったときも戻す
            const resetForm = pickingDraft.value.trim() === '' || (pickingDraft.form === 'received' && code !== compareFrom);
            update(pickingDraft.id, { from: code, ...(resetForm ? { form: defaultForm(code, to, home, local) } : {}) });
          }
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
  empty: boolean;
  duplicate: boolean;
  same: boolean;
  valid: boolean;
}

interface RateDraftCardProps {
  index: number;
  check: DraftCheck;
  to: string;
  compareFrom: string;
  home: string;
  local: string | undefined;
  quote: (from: string) => { refRate: number | undefined; give: number | undefined };
  autoFocus: boolean;
  canRemove: boolean;
  onChange: (patch: Partial<Draft>) => void;
  onPickFrom: () => void;
  onRemove: () => void;
  onEnter: () => void;
}

/** 1 つの通貨のレートの欄（両替元 → 両替先、店頭のレート、表示形式、受取額のプレビュー） */
function RateDraftCard({ index, check, to, compareFrom, home, local, quote, autoFocus, canRemove, onChange, onPickFrom, onRemove, onEnter }: RateDraftCardProps): ReactElement {
  const { t, lang, locale } = useI18n();
  const { draft, v, duplicate, same } = check;
  const { from, form, value } = draft;
  const pair = `${from} → ${to}`;
  const forms = from === compareFrom ? RATE_FORMS : RATE_FORMS.filter((f) => f !== 'received');
  const { refRate, give } = quote(from);
  const suggestion = refRate !== undefined && v !== undefined ? suggestForm(form, v, refRate) : undefined;
  // 形の取り違えが疑われる間は、桁外れの受取額を出さない
  const result = give !== undefined && refRate !== undefined && v !== undefined && !suggestion && !same ? rateFormResult(give, refRate, form, v) : undefined;
  const { prefix, suffix } = formAffixes(form, from, to);
  const market = refRate === undefined ? undefined : marketValue(form, refRate, give);
  const formLabel = (f: RateForm): string => t(`fee.form.${f}` as MessageKey, { from, to });

  const column = boardColumn(from, to, home, local);
  const hint = form === 'received' ? t('fee.hintReceived') : column.side === 'buy' ? t('fee.hintBuy', { code: column.code }) : t('fee.hintSell', { code: column.code });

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
      <label className="rate-field">
        {prefix && <span className="rate-field__affix">{prefix}</span>}
        <NumberInput
          className="rate-field__input"
          data-autofocus={autoFocus ? true : undefined}
          aria-label={`${t('fee.shopRate')}（${pair}）`}
          placeholder={market === undefined ? '0' : formatRate(market, locale)}
          locale={locale}
          value={value}
          onValueChange={(next) => onChange({ value: next })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onEnter();
          }}
        />
        <span className="rate-field__affix">{suffix}</span>
      </label>
      <label className="form-row">
        <span>{t('fee.form')}</span>
        <span className="form-row__picker">
          <select className="form-row__select" aria-label={`${t('fee.form')}（${pair}）`} value={form} onChange={(e) => onChange({ form: e.target.value as RateForm })}>
            {forms.map((f) => (
              <option key={f} value={f}>
                {formLabel(f)}
              </option>
            ))}
          </select>
          <IconUpDown />
        </span>
      </label>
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
        ) : result ? (
          <p className="rate-draft__result">
            <span>{from === compareFrom ? t('fee.receive') : t('fee.receiveEquiv', { amount: formatMoney(give!, from, locale) })}</span>
            <strong className="num" data-testid="fee-preview">
              {formatMoney(result.received, to, locale)}
            </strong>
            <span className={`num ${result.lossPercent > 0 ? 'bad' : 'good'}`} data-testid="fee-preview-diff">
              {signedPercent(result.lossPercent, locale, 2)}
            </span>
          </p>
        ) : (
          <p className="rate-draft__hint">{v !== undefined && give === undefined ? t('fee.needAmount') : hint}</p>
        )}
        {result && result.lossPercent < -2 && (
          <p className="warn" role="status">
            {t('fee.tooGood')}
          </p>
        )}
      </div>
    </div>
  );
}

/** 丸い印の色の番号（A から順に 6 色を回す） */
export function badgeTone(letter: string): number {
  const c = letter.charCodeAt(0) - 65;
  return c >= 0 && c < 26 ? c % 6 : 0;
}
