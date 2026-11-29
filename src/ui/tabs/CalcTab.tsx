// 電卓のタブ（R-CALC）。式を全部表示し、結果を換算のタブへ送れる。
import { useState, type ReactElement } from 'react';
import { useI18n } from '../../i18n';
import { useApp } from '../../state/AppContext';
import { evaluate, toDisplayNumber } from '../../core/calc/evaluate';
import { currencyDigits, decimalSeparator, groupExpressionDisplay } from '../../core/format';
import { Keypad, type KeypadKey } from '../components/Keypad';

const OPS = new Set(['+', '−', '×', '÷']);

export function CalcTab(): ReactElement {
  const { t, locale } = useI18n();
  const { converter, setConverter, goTab, toast } = useApp();
  const [expr, setExpr] = useState('');
  const [target, setTarget] = useState(converter.active);
  const dec = decimalSeparator(locale);

  const result = expr === '' ? undefined : evaluate(expr.split(dec).join('.'));
  const value = result?.ok ? toDisplayNumber(result.value) : undefined;
  const nf = new Intl.NumberFormat(locale, { maximumSignificantDigits: 12, numberingSystem: 'latn' });

  const onKey = (key: KeypadKey): void => {
    if (key === 'C') return setExpr('');
    if (key === '⌫') return setExpr((e) => e.slice(0, -1));
    if (key === '=') {
      if (value !== undefined) setExpr(String(value).replace('.', dec).replace(/^-/, '−'));
      return;
    }
    if (key === '±') {
      setExpr((e) => (e.startsWith('−(') && e.endsWith(')') ? e.slice(2, -1) : e === '' ? '−' : `−(${e})`));
      return;
    }
    if (expr.length >= 200) return;
    if (OPS.has(key)) {
      setExpr((e) => (e !== '' && OPS.has(e.slice(-1)) ? e.slice(0, -1) + key : e === '' && key !== '−' ? e : e + key));
      return;
    }
    setExpr((e) => e + key);
  };

  const send = (): void => {
    if (value === undefined) return;
    if (value < 0) {
      toast(t('calc.negative'));
      return;
    }
    const f = 10 ** currencyDigits(target);
    const amount = Math.round(value * f) / f;
    const codes = converter.codes.includes(target) ? converter.codes : [...converter.codes, target];
    setConverter({ codes, active: target, amount });
    goTab('converter');
  };

  let resultText = '';
  if (result && !result.ok && result.error === 'divideByZero') resultText = t('calc.error');
  else if (value !== undefined) resultText = nf.format(value);

  return (
    <>
      <div className="content content--with-keypad" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
        <div className="card card__pad calc-display">
          <div className="note num" style={{ margin: 0, minHeight: '1.4em', overflowX: 'auto', whiteSpace: 'nowrap' }} data-testid="calc-expr">
            <bdi>{expr ? groupExpressionDisplay(expr, locale) : '0'}</bdi>
          </div>
          <div className="hero num" aria-live="polite" data-testid="calc-result">
            {resultText || (expr === '' ? '0' : '…')}
          </div>
        </div>
        <div className="pair" style={{ marginBlock: 'var(--space-2)', flex: 'none' }}>
          <label className="field__label" htmlFor="calc-target">
            {t('calc.sendTo')}
          </label>
          <select id="calc-target" className="input" style={{ flex: 1 }} value={target} onChange={(e) => setTarget(e.target.value)}>
            {converter.codes.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <button type="button" className="key key--accent" style={{ paddingInline: 'var(--space-4)', fontSize: 'var(--font-body)' }} disabled={value === undefined} onClick={send}>
            {t('calc.send')}
          </button>
        </div>
      </div>
      <Keypad layout="calculator" onKey={onKey} />
    </>
  );
}
