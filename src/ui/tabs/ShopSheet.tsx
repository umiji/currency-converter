// 両替所のレートを追加・編集する、下から出る板（T-005、T-014）。
// 上から: 名前 → 通貨の組（出す通貨を選べる） → 店頭のレートの欄と表示の形 → 受取額のプレビュー。
import { useState, type ReactElement } from 'react';
import { useI18n, type MessageKey } from '../../i18n';
import { boardColumn, defaultForm, nextLetter, RATE_FORMS, rateFormResult, suggestForm, type RateForm } from '../../core/fee';
import { formatMoney, formatPercent, formatRate } from '../../core/format';
import type { Shop, ShopRate } from '../../state/settings';
import { currencyName } from '../../core/currencies';
import { CurrencyMark } from '../components/CurrencyMark';
import { CurrencyPicker } from '../components/CurrencyPicker';
import { Sheet } from '../components/Sheet';
import { NumberInput } from '../components/NumberInput';
import { IconChevronRight, IconUpDown } from '../components/icons';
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

/** 板の使い方。新しい両替所を足す・両替所に通貨を足す・1 つのレートを直す（T-014） */
export type ShopSheetMode = { kind: 'newShop' } | { kind: 'addRate'; shopId: string } | { kind: 'edit'; shopId: string; rateId: string };

interface ShopSheetProps {
  open: boolean;
  mode: ShopSheetMode;
  /** 受け取る通貨（両替のタブの上の組の to） */
  to: string;
  /** 両替のタブの上の組の from。「受け取った金額」の形は、出す通貨がこれと同じときだけ使える */
  compareFrom: string;
  home: string;
  /** いる国の通貨（店頭の掲示の通貨とみなす。分からなければ undefined） */
  local: string | undefined;
  /** 出す通貨ごとの、市場レート（1 from あたり何 to か）と、両替する金額と同じ価値の額 */
  quote: (from: string) => { refRate: number | undefined; give: number | undefined };
  /** 足す・直す両替所（新しい両替所のときは undefined） */
  shop: Shop | undefined;
  /** 新しい組の、出す通貨の最初の候補 */
  defaultFrom: string;
  usedLetters: readonly string[];
  recent: readonly string[];
  onSave: (shop: Shop) => void;
  onDelete: (shopId: string, rateId: string) => void;
  onClose: () => void;
}

export function ShopSheet({ open, mode, to, compareFrom, home, local, quote, shop, defaultFrom, usedLetters, recent, onSave, onDelete, onClose }: ShopSheetProps): ReactElement {
  const { t, lang, locale } = useI18n();
  const rate = mode.kind === 'edit' ? shop?.rates.find((r) => r.id === mode.rateId) : undefined;
  const [from, setFrom] = useState(rate?.from ?? defaultFrom);
  const [form, setForm] = useState<RateForm>(rate?.form ?? defaultForm(rate?.from ?? defaultFrom, to, home, local));
  const [value, setValue] = useState(rate?.value ?? '');
  const [name, setName] = useState(shop?.name ?? '');
  const [picking, setPicking] = useState(false);
  const letter = shop?.letter ?? nextLetter(usedLetters);
  const defaultName = t('fee.shopDefault', { n: letter });

  // この両替所の、同じ受け取る通貨のほかのレートの出す通貨（同じ組を 2 つ作らない）
  const takenFroms = (shop?.rates ?? []).filter((r) => r.to === to && r.id !== rate?.id).map((r) => r.from);
  const duplicate = takenFroms.includes(from);
  const sameCurrency = from === to;
  const forms = from === compareFrom ? RATE_FORMS : RATE_FORMS.filter((f) => f !== 'received');

  const { refRate, give } = quote(from);
  const v = readNumber(value, locale);
  const isValid = v !== undefined && (form === 'received' ? v >= 0 : v > 0) && !duplicate && !sameCurrency;
  const suggestion = refRate !== undefined && v !== undefined ? suggestForm(form, v, refRate) : undefined;
  // 形の取り違えが疑われる間は、桁外れの受取額を大きく出さない
  const result = give !== undefined && refRate !== undefined && v !== undefined && !suggestion && !sameCurrency ? rateFormResult(give, refRate, form, v) : undefined;
  const { prefix, suffix } = formAffixes(form, from, to);
  const market = refRate === undefined ? undefined : marketValue(form, refRate, give);
  const formLabel = (f: RateForm): string => t(`fee.form.${f}` as MessageKey, { from, to });

  const column = boardColumn(from, to, home, local);
  let hint: string;
  if (form === 'received') hint = t('fee.hintReceived');
  else if (column.side === 'buy') hint = t('fee.hintBuy', { code: column.code });
  else hint = t('fee.hintSell', { code: column.code });

  let diff: string | undefined;
  if (result) {
    diff =
      result.lossPercent > 0
        ? t('fee.diffWorse', { amount: formatMoney(result.loss, to, locale), pct: signedPercent(result.lossPercent, locale, 2) })
        : t('fee.diffBetter', { amount: formatMoney(-result.loss, to, locale), pct: signedPercent(result.lossPercent, locale, 2) });
  }

  const save = (): void => {
    if (!isValid) return;
    const nextRate: ShopRate = { id: rate?.id ?? newId(), from, to, form, value: value.trim(), savedAt: Date.now() };
    const base: Shop = shop ?? { id: newId(), letter, name: '', rates: [] };
    const rates = rate ? base.rates.map((r) => (r.id === rate.id ? nextRate : r)) : [...base.rates, nextRate];
    onSave({ ...base, name: name.trim(), rates });
  };

  const changeFrom = (code: string): void => {
    setFrom(code);
    setPicking(false);
    // 値をまだ入れていなければ、その組の既定の形に合わせる。形が使えなくなったときも戻す
    if (value.trim() === '' || (form === 'received' && code !== compareFrom)) setForm(defaultForm(code, to, home, local));
  };

  const title = mode.kind === 'newShop' ? t('fee.addShop') : mode.kind === 'addRate' ? t('fee.addCurrency') : t('fee.editShop');
  const deleteLabel = shop && shop.rates.length > 1 ? t('fee.deleteRate', { pair: `${from} → ${to}` }) : t('fee.delete');

  return (
    <Sheet open={open} title={title} onClose={onClose} confirm={{ label: rate ? t('common.done') : t('fee.add'), onClick: save, disabled: !isValid }}>
      {/* 上から: 名前 → 通貨の組 → 店頭のレート → 受取額。名前は両替所ごとに 1 つで、どのレートの板からでも直せる（T-014） */}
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

      <h3 className="section-title">{t('fee.pairTitle')}</h3>
      <div className="card">
        <button type="button" className="row row--button pair-row" onClick={() => setPicking(true)} aria-label={`${t('fee.pairFrom')}: ${currencyName(from, lang)}`} data-testid="shop-from">
          <CurrencyMark code={from} locale={locale} className="fx__symbol" />
          <span className="row__main">
            <span className="pair-row__label">{t('fee.pairFrom')}</span>
            <span className="pair-row__code">
              {from} → {to}
            </span>
          </span>
          <IconChevronRight />
        </button>
      </div>
      {duplicate && (
        <p className="warn" role="alert">
          {t('fee.pairDuplicate', { code: from })}
        </p>
      )}
      {sameCurrency && (
        <p className="warn" role="alert">
          {t('fee.pairSame')}
        </p>
      )}

      <h3 className="section-title">{t('fee.shopRate')}</h3>
      <div className="card">
        <label className="rate-field">
          {prefix && <span className="rate-field__affix">{prefix}</span>}
          <NumberInput
            className="rate-field__input"
            data-autofocus
            aria-label={t('fee.shopRate')}
            placeholder={market === undefined ? '0' : formatRate(market, locale)}
            locale={locale}
            value={value}
            onValueChange={setValue}
            onKeyDown={(e) => {
              if (e.key === 'Enter') save();
            }}
          />
          <span className="rate-field__affix">{suffix}</span>
        </label>
        <label className="form-row">
          <span>{t('fee.form')}</span>
          <span className="form-row__picker">
            <select className="form-row__select" value={form} onChange={(e) => setForm(e.target.value as RateForm)}>
              {forms.map((f) => (
                <option key={f} value={f}>
                  {formLabel(f)}
                </option>
              ))}
            </select>
            <IconUpDown />
          </span>
        </label>
      </div>
      <p className="note">{hint}</p>
      {suggestion && (
        <p className="warn" role="alert">
          {t('fee.suggest', { form: formLabel(suggestion) })}{' '}
          <button type="button" className="link-button" onClick={() => setForm(suggestion)}>
            {t('fee.suggestApply')}
          </button>
        </p>
      )}
      {result && result.lossPercent < -2 && (
        <p className="warn" role="status">
          {t('fee.tooGood')}
        </p>
      )}
      <div aria-live="polite">
        {result && (
          <div className="card preview">
            <span className="preview__label">{from === compareFrom ? t('fee.receive') : t('fee.receiveEquiv', { amount: formatMoney(give!, from, locale) })}</span>
            <span className="preview__amount num" data-testid="fee-preview">
              {formatMoney(result.received, to, locale)}
            </span>
            {diff && (
              <span className={`preview__diff ${result.lossPercent > 0 ? 'bad' : 'good'}`} data-testid="fee-preview-diff">
                {diff}
              </span>
            )}
          </div>
        )}
        {!result && isValid && !suggestion && give === undefined && <p className="note">{t('fee.needAmount')}</p>}
      </div>

      {rate && shop && (
        <div className="card">
          <button type="button" className="add-row add-row--danger" onClick={() => onDelete(shop.id, rate.id)}>
            {deleteLabel}
          </button>
        </div>
      )}

      <CurrencyPicker open={picking} title={t('fee.pairFrom')} onClose={() => setPicking(false)} onPick={changeFrom} recent={recent} existing={takenFroms} />
    </Sheet>
  );
}

/** 丸い印の色の番号（A から順に 6 色を回す） */
export function badgeTone(letter: string): number {
  const c = letter.charCodeAt(0) - 65;
  return c >= 0 && c < 26 ? c % 6 : 0;
}
