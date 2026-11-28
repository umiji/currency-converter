// 換算のタブ（R-CONV、DD-06）。通貨の行は押せる行。触れた行が入力中になり、下の独自キーパッドで入力する。
// 「編集」で、取っ手での並べ替え・上へ／下へ・消すができる（WCAG 2.5.7）。
import { useRef, useState, type ReactElement } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useI18n } from '../../i18n';
import { useApp } from '../../state/AppContext';
import { convert } from '../../core/rates';
import { decimalSeparator, formatAmount } from '../../core/format';
import { parseKeypadNumber, parsePastedNumber } from '../../core/parse';
import { evaluate, isExpression, toDisplayNumber } from '../../core/calc/evaluate';
import { currencyName } from '../../core/currencies';
import { copyText } from '../../platform/device';
import { Keypad, type KeypadKey } from '../components/Keypad';
import { CurrencyPicker } from '../components/CurrencyPicker';
import { CurrencyMark } from '../components/CurrencyMark';
import { IconDown, IconGrip, IconMinusCircle, IconPlus, IconUp } from '../components/icons';

const OPS = new Set(['+', '−', '×', '÷', '%']);
const MAX_TEXT = 40;

/** 入力の文字から金額を出す。読めなければ undefined（直前の値を保つ。R-CONV-05） */
export function amountFromText(text: string, locale: string): number | undefined {
  if (text === '') return 0;
  const dec = decimalSeparator(locale);
  if (isExpression(text)) {
    const normalized = text.split(dec).join('.');
    const r = evaluate(normalized);
    if (!r.ok) return undefined;
    const v = toDisplayNumber(r.value);
    return v >= 0 ? v : undefined;
  }
  return parseKeypadNumber(text, locale);
}

interface EditState {
  text: string;
  /** 触れた直後の最初のキーで値を置き換える */
  fresh: boolean;
}

export function ConverterTab({ editing, footer }: { editing: boolean; footer?: React.ReactNode }): ReactElement {
  const { t, lang, locale } = useI18n();
  const { rates, converter, setConverter, entitlements, country, toast, settings } = useApp();
  const [edit, setEdit] = useState<EditState>({ text: '', fresh: true });
  const [pickerOpen, setPickerOpen] = useState(false);
  const longPress = useRef<number | undefined>(undefined);
  const table = rates.stored?.payload.rates;
  const unverified = rates.stored?.payload.unverified ?? [];

  const valueOf = (code: string): number | undefined =>
    code === converter.active ? converter.amount : table ? convert(table, converter.amount, converter.active, code) : undefined;

  const activate = (code: string): void => {
    if (code === converter.active) return;
    const v = valueOf(code);
    setConverter((c) => ({ ...c, active: code, amount: v !== undefined && Number.isFinite(v) ? v : 0 }));
    setEdit({ text: '', fresh: true });
  };

  const applyText = (text: string): void => {
    const amount = amountFromText(text, locale);
    setEdit({ text, fresh: false });
    if (amount !== undefined) setConverter((c) => ({ ...c, amount }));
  };

  const onKey = (key: KeypadKey): void => {
    const base = edit.fresh ? '' : edit.text;
    if (key === 'C') {
      applyText('');
      return;
    }
    if (key === '⌫') {
      applyText(base.slice(0, -1));
      return;
    }
    if (key === '=') {
      const amount = amountFromText(base, locale);
      if (amount === undefined) return;
      setConverter((c) => ({ ...c, amount }));
      setEdit({ text: '', fresh: true });
      return;
    }
    if (base.length >= MAX_TEXT) return;
    if (OPS.has(key)) {
      // 触れた直後に演算子を押したら、今の値に続ける
      const start = edit.fresh && converter.amount > 0 ? plainNumber(converter.amount, locale) : base;
      if (start === '' && key !== '−') return;
      const last = start.slice(-1);
      const next = OPS.has(last) && key !== '%' ? start.slice(0, -1) + key : start + key;
      applyText(next);
      return;
    }
    applyText(base + key);
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 0, tolerance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = (e: DragEndEvent): void => {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    setConverter((c) => {
      const from = c.codes.indexOf(String(active.id));
      const to = c.codes.indexOf(String(over.id));
      return { ...c, codes: arrayMove(c.codes, from, to) };
    });
  };

  const move = (code: string, delta: number): void =>
    setConverter((c) => {
      const i = c.codes.indexOf(code);
      const j = i + delta;
      if (j < 0 || j >= c.codes.length) return c;
      return { ...c, codes: arrayMove(c.codes, i, j) };
    });

  const removeCode = (code: string): void =>
    setConverter((c) => {
      if (c.codes.length <= 1) return c;
      const codes = c.codes.filter((x) => x !== code);
      if (c.active !== code) return { ...c, codes };
      const nextActive = codes[0]!;
      const v = table ? convert(table, c.amount, c.active, nextActive) : undefined;
      return { codes, active: nextActive, amount: v ?? 0 };
    });

  const addCode = (code: string): void => {
    setPickerOpen(false);
    if (converter.codes.includes(code)) return;
    if (converter.codes.length >= entitlements.limit('converter.maxCurrencies')) {
      toast(t('converter.limit'));
      return;
    }
    setConverter((c) => ({ ...c, codes: [...c.codes, code] }));
  };

  const startLongPress = (code: string, text: string): void => {
    window.clearTimeout(longPress.current);
    longPress.current = window.setTimeout(async () => {
      if (await copyText(text)) toast(t('converter.copied', { value: `${text} ${code}` }));
    }, 550);
  };
  const cancelLongPress = (): void => window.clearTimeout(longPress.current);

  const onPaste = (e: React.ClipboardEvent): void => {
    const n = parsePastedNumber(e.clipboardData.getData('text'), locale);
    if (n !== undefined && n >= 0) {
      setConverter((c) => ({ ...c, amount: n }));
      setEdit({ text: '', fresh: true });
    }
  };

  const onKeyDown = (e: React.KeyboardEvent): void => {
    // パソコンの物理キーボードからの入力
    const map: Record<string, KeypadKey> = { '*': '×', '/': '÷', '-': '−', Enter: '=', Backspace: '⌫', Escape: 'C', '.': decimalSeparator(locale), ',': decimalSeparator(locale) };
    const k = map[e.key] ?? (/^[0-9+%]$/.test(e.key) ? e.key : undefined);
    if (k) {
      e.preventDefault();
      onKey(k);
    }
  };

  return (
    <>
      <div className="content content--with-keypad" onPaste={onPaste} onKeyDown={onKeyDown}>
        {!table && rates.loaded && !rates.refreshing && rates.lastResult === 'offline' && <p className="warn">{t('converter.noRates')}</p>}
        {!table && rates.loaded && !rates.refreshing && rates.lastResult === 'failed' && (
          <div className="warn" role="alert">
            <p style={{ margin: 0 }}>{t('converter.fetchFailed')}</p>
            <button type="button" className="link-button" onClick={() => void rates.refresh()}>
              {t('common.retry')}
            </button>
          </div>
        )}
        {unverified.some((c) => converter.codes.includes(c)) && (
          <p className="note">{t('status.unverified', { codes: unverified.filter((c) => converter.codes.includes(c)).join(', ') })}</p>
        )}
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={converter.codes} strategy={verticalListSortingStrategy}>
            <ul className="list card" aria-label={t('tab.converter')}>
              {converter.codes.map((code, i) => {
                const isActive = code === converter.active;
                const v = valueOf(code);
                const shown = isActive && !edit.fresh ? edit.text : v === undefined ? t('common.dash') : formatAmount(v, code, locale);
                return (
                  <CurrencyRow
                    key={code}
                    code={code}
                    name={currencyName(code, lang)}
                    locale={locale}
                    shown={shown}
                    isActive={isActive}
                    isEditing={editing}
                    isUnverified={unverified.includes(code)}
                    canUp={i > 0}
                    canDown={i < converter.codes.length - 1}
                    canRemove={converter.codes.length > 1}
                    onActivate={() => activate(code)}
                    onUp={() => move(code, -1)}
                    onDown={() => move(code, 1)}
                    onRemove={() => removeCode(code)}
                    onPressStart={() => v !== undefined && startLongPress(code, formatAmount(v, code, locale))}
                    onPressEnd={cancelLongPress}
                  />
                );
              })}
            </ul>
          </SortableContext>
        </DndContext>
        <div className="card">
          <button type="button" className="add-row" onClick={() => setPickerOpen(true)}>
            <IconPlus /> {t('converter.add')}
          </button>
        </div>
        {rates.stored && (
          <p className="note">
            {t(rates.stored.payload.source === 'oxr' ? 'status.source.oxr' : 'status.source.frankfurter')}
            {' · '}
            {t('converter.copyHint')}
          </p>
        )}
        {footer}
        <AdSlotPlaceholder />
      </div>
      {!editing && <Keypad layout="converter" onKey={onKey} />}
      <CurrencyPicker
        open={pickerOpen}
        title={t('picker.title')}
        onClose={() => setPickerOpen(false)}
        onPick={addCode}
        existing={converter.codes}
        country={country}
        recent={[settings.home]}
      />
    </>
  );
}

/** 金額を、キーパッドで打てる形の文字にする（指数の表示になる額は空にする） */
function plainNumber(n: number, locale: string): string {
  const s = String(Number(n.toPrecision(12)));
  return /e/i.test(s) ? '' : s.replace('.', decimalSeparator(locale));
}

function AdSlotPlaceholder(): ReactElement | null {
  const { entitlements } = useApp();
  // 広告の枠は、中身をスクロールした最後に置く（設計書 9.4 節）。第 1 段階では出さない
  return entitlements.isEnabled('ads.show') ? <div className="ad-slot" aria-hidden /> : null;
}

interface RowProps {
  code: string;
  name: string;
  locale: string;
  shown: string;
  isActive: boolean;
  isEditing: boolean;
  isUnverified: boolean;
  canUp: boolean;
  canDown: boolean;
  canRemove: boolean;
  onActivate: () => void;
  onUp: () => void;
  onDown: () => void;
  onRemove: () => void;
  onPressStart: () => void;
  onPressEnd: () => void;
}

function CurrencyRow(p: RowProps): ReactElement {
  const { t } = useI18n();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: p.code, disabled: !p.isEditing });
  const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 2 : undefined, position: 'relative' as const, background: isDragging ? 'var(--color-surface-raised)' : undefined };
  const label = t('converter.row', { name: p.name, code: p.code, amount: p.shown });

  if (p.isEditing) {
    return (
      <li ref={setNodeRef} style={style} data-testid={`row-${p.code}`}>
        <div className="row">
          <button type="button" className="danger-btn" aria-label={t('common.remove', { name: p.code })} disabled={!p.canRemove} onClick={p.onRemove}>
            <IconMinusCircle />
          </button>
          <span className="row__main">
            <span className="row__code">{p.code}</span>
            <span className="row__name">{p.name}</span>
          </span>
          <button type="button" className="mini-btn" aria-label={t('common.moveUp', { name: p.code })} disabled={!p.canUp} onClick={p.onUp}>
            <IconUp />
          </button>
          <button type="button" className="mini-btn" aria-label={t('common.moveDown', { name: p.code })} disabled={!p.canDown} onClick={p.onDown}>
            <IconDown />
          </button>
          <button type="button" className="handle" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label={t('converter.reorder', { name: p.code })}>
            <IconGrip />
          </button>
        </div>
      </li>
    );
  }

  return (
    <li ref={setNodeRef} style={style} data-testid={`row-${p.code}`}>
      <button
        type="button"
        className={`row row--button${p.isActive ? ' row--active' : ''}`}
        aria-label={label}
        aria-pressed={p.isActive}
        onClick={p.onActivate}
        onPointerDown={p.onPressStart}
        onPointerUp={p.onPressEnd}
        onPointerLeave={p.onPressEnd}
        onPointerCancel={p.onPressEnd}
        onContextMenu={(e) => e.preventDefault()}
      >
        <CurrencyMark code={p.code} locale={p.locale} className="badge" />
        <span className="row__main" aria-hidden>
          <span className="row__code">
            {p.code}
            {p.isUnverified && <span title={t('converter.unverifiedMark')}> ⚠</span>}
          </span>
          <span className="row__name">{p.name}</span>
        </span>
        <span className="row__amount" aria-hidden data-testid={`amount-${p.code}`}>
          <bdi>{p.shown || '0'}</bdi>
          {p.isActive && <span className="caret" />}
        </span>
      </button>
    </li>
  );
}
