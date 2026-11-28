// 両替所の記録を追加・編集する、下から出る板（T-005、docs/exchange-tab-redesign.md 8.1 節）。
// 上から: 受取額のプレビュー → 店頭のレートの欄と表示の形 → 名前。
import { useState, type ReactElement } from 'react';
import { useI18n, type MessageKey } from '../../i18n';
import { defaultForm, nextLetter, RATE_FORMS, rateFormResult, suggestForm, type RateForm } from '../../core/fee';
import { formatMoney, formatPercent, formatRate } from '../../core/format';
import type { ShopEntry } from '../../state/settings';
import { Sheet } from '../components/Sheet';
import { IconUpDown } from '../components/icons';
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

interface ShopSheetProps {
  open: boolean;
  from: string;
  to: string;
  home: string;
  /** 市場レート（1 from あたり何 to か） */
  refRate: number | undefined;
  give: number | undefined;
  /** 編集するときの記録。追加のときは undefined */
  entry: ShopEntry | undefined;
  usedLetters: readonly string[];
  onSave: (entry: ShopEntry) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
}

export function ShopSheet({ open, from, to, home, refRate, give, entry, usedLetters, onSave, onDelete, onClose }: ShopSheetProps): ReactElement {
  const { t, locale } = useI18n();
  const [form, setForm] = useState<RateForm>(entry?.form ?? defaultForm(from, to, home));
  const [value, setValue] = useState(entry?.value ?? '');
  const [name, setName] = useState(entry?.name ?? '');
  const letter = entry?.letter ?? nextLetter(usedLetters);
  const defaultName = t('fee.shopDefault', { n: letter });

  const v = readNumber(value, locale);
  const isValid = v !== undefined && (form === 'received' ? v >= 0 : v > 0);
  const suggestion = refRate !== undefined && v !== undefined ? suggestForm(form, v, refRate) : undefined;
  // 形の取り違えが疑われる間は、桁外れの受取額を大きく出さない
  const result = give !== undefined && refRate !== undefined && v !== undefined && !suggestion ? rateFormResult(give, refRate, form, v) : undefined;
  const { prefix, suffix } = formAffixes(form, from, to);
  const market = refRate === undefined ? undefined : marketValue(form, refRate, give);
  const formLabel = (f: RateForm): string => t(`fee.form.${f}` as MessageKey, { from, to });

  let hint: string;
  if (form === 'received') hint = t('fee.hintReceived');
  else if (to === home && from !== home) hint = t('fee.hintBuy', { code: from });
  else hint = t('fee.hintSell', { code: to });

  let diff: string | undefined;
  if (result) {
    diff =
      result.lossPercent > 0
        ? t('fee.diffWorse', { amount: formatMoney(result.loss, to, locale), pct: signedPercent(result.lossPercent, locale, 2) })
        : t('fee.diffBetter', { amount: formatMoney(-result.loss, to, locale), pct: signedPercent(result.lossPercent, locale, 2) });
  }

  const save = (): void => {
    if (!isValid) return;
    onSave({ id: entry?.id ?? newId(), letter, name: name.trim(), form, value: value.trim(), from, to, savedAt: Date.now() });
  };

  return (
    <Sheet open={open} title={entry ? t('fee.editShop') : t('fee.addShop')} onClose={onClose} confirm={{ label: entry ? t('common.done') : t('fee.add'), onClick: save, disabled: !isValid }}>
      {/* 最初は入力の欄だけを出す。受取額は、レートを入れてから欄の下に出す（入力の欄と誤解させない・打つ間に欄をずらさない） */}
      <h3 className="section-title">{t('fee.shopRate')}</h3>
      <div className="card">
        <label className="rate-field">
          {prefix && <span className="rate-field__affix">{prefix}</span>}
          <input
            className="rate-field__input"
            data-autofocus
            inputMode="decimal"
            autoComplete="off"
            aria-label={t('fee.shopRate')}
            placeholder={market === undefined ? '0' : formatRate(market, locale)}
            value={value}
            onChange={(e) => setValue(e.target.value.slice(0, 20))}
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
              {RATE_FORMS.map((f) => (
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
            <span className="preview__label">{t('fee.receive')}</span>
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

      {entry && (
        <div className="card">
          <button type="button" className="add-row add-row--danger" onClick={() => onDelete(entry.id)}>
            {t('fee.delete')}
          </button>
        </div>
      )}
    </Sheet>
  );
}

/** 丸い印の色の番号（A から順に 6 色を回す） */
export function badgeTone(letter: string): number {
  const c = letter.charCodeAt(0) - 65;
  return c >= 0 && c < 26 ? c % 6 : 0;
}
