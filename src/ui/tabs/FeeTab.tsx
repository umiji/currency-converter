// 両替のタブ（R-FEE、設計書 9.3・9.4 節）。比べる相手を並べ、受け取れる額の多い順に出す。
import { useEffect, useState, type ReactElement } from 'react';
import { useI18n } from '../../i18n';
import { useApp } from '../../state/AppContext';
import { load, save } from '../../platform/storage';
import { validateFee, type FeeState, type ShopEntry } from '../../state/settings';
import { crossRate } from '../../core/rates';
import { cardResult, looksInverted, shopResult, sortByReceived, type Comparison, type FeeResult } from '../../core/fee';
import { formatMoney, formatPercent, formatRate } from '../../core/format';
import { parseKeypadNumber, parsePastedNumber } from '../../core/parse';
import { CurrencyPicker } from '../components/CurrencyPicker';
import { IconMinusCircle, IconPlus, IconSwap } from '../components/icons';
import { formatTime } from '../components/StatusChip';

export function readNumber(text: string, locale: string): number | undefined {
  if (text.trim() === '') return undefined;
  return parseKeypadNumber(text, locale) ?? parsePastedNumber(text, locale);
}

let idSeq = 0;
const newId = (): string => `s${Date.now().toString(36)}${(idSeq++).toString(36)}`;

export function FeeTab(): ReactElement {
  const { t, locale } = useI18n();
  const { rates, settings, entitlements, converter } = useApp();
  const [state, setState] = useState<FeeState>(() => ({
    from: settings.home,
    to: converter.codes.find((c) => c !== settings.home) ?? 'USD',
    give: '',
    shops: [{ id: newId(), name: '', mode: 'perFrom', value: '' }],
  }));
  const [loaded, setLoaded] = useState(false);
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);

  useEffect(() => {
    void load('fee', validateFee).then((s) => {
      if (s) setState(s.shops.length > 0 ? s : { ...s, shops: [{ id: newId(), name: '', mode: 'perFrom', value: '' }] });
      setLoaded(true);
    });
  }, []);
  useEffect(() => {
    if (loaded) void save('fee', state);
  }, [state, loaded]);

  const table = rates.stored?.payload.rates;
  const ref = table ? crossRate(table, state.from, state.to) : undefined;
  const give = readNumber(state.give, locale);

  const updateShop = (id: string, patch: Partial<ShopEntry>): void =>
    setState((s) => ({ ...s, shops: s.shops.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));

  const results: Comparison[] = [];
  const perShop = new Map<string, FeeResult | undefined>();
  state.shops.forEach((shop, i) => {
    const v = readNumber(shop.value, locale);
    const r = give !== undefined && ref !== undefined && v !== undefined ? shopResult(give, ref, shop.mode, v) : undefined;
    perShop.set(shop.id, r);
    if (r) results.push({ id: shop.id, label: shop.name || t('fee.shopDefault', { n: i + 1 }), result: r });
  });
  const showCard = entitlements.isEnabled('fee.cardComparison') && state.from === settings.home && settings.cardFee >= 0;
  const card = showCard && give !== undefined && ref !== undefined ? cardResult(give, ref, settings.cardFee) : undefined;
  if (card) results.push({ id: 'card', label: t('fee.card', { pct: formatPercent(settings.cardFee, locale, 1) }), result: card });
  const sorted = sortByReceived(results);
  const bestId = sorted.length > 1 ? sorted[0]!.id : undefined;
  const canAdd = state.shops.length < Math.min(20, entitlements.limit('fee.maxComparisons'));

  const money = (v: number, code: string): string => formatMoney(v, code, locale);
  const homeValue = (v: number, code: string): string | undefined => {
    if (!table || code === settings.home) return undefined;
    const r = crossRate(table, code, settings.home);
    return r === undefined ? undefined : money(v * r, settings.home);
  };

  return (
    <div className="content">
      <div className="pair" style={{ marginBlock: 'var(--space-3)' }}>
        <button type="button" className="pair__btn" onClick={() => setPicking('from')}>
          {state.from}
        </button>
        <button type="button" className="icon-btn" aria-label={t('fee.swap')} onClick={() => setState((s) => ({ ...s, from: s.to, to: s.from }))}>
          <IconSwap />
        </button>
        <button type="button" className="pair__btn" onClick={() => setPicking('to')}>
          {state.to}
        </button>
      </div>

      <div className="card">
        <div className="field">
          <label htmlFor="fee-give">
            {t('fee.give')}（{state.from}）
          </label>
          <input id="fee-give" className="input input--big" inputMode="decimal" autoComplete="off" value={state.give} onChange={(e) => setState((s) => ({ ...s, give: e.target.value.slice(0, 20) }))} />
        </div>
        {give !== undefined && ref !== undefined && (
          <p className="note">
            {t('fee.reference')}: <strong className="num">{money(give * ref, state.to)}</strong>（1 {state.from} = {formatRate(ref, locale)} {state.to}）
          </p>
        )}
      </div>

      {state.shops.map((shop, i) => {
        const v = readNumber(shop.value, locale);
        const inverted = ref !== undefined && v !== undefined && looksInverted(shop.mode, v, ref);
        const r = perShop.get(shop.id);
        return (
          <section key={shop.id} className="card" aria-label={shop.name || t('fee.shopDefault', { n: i + 1 })}>
            <div className="field">
              <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
                <input
                  className="input"
                  aria-label={t('fee.shopName')}
                  placeholder={t('fee.shopDefault', { n: i + 1 })}
                  value={shop.name}
                  maxLength={40}
                  onChange={(e) => updateShop(shop.id, { name: e.target.value })}
                />
                {state.shops.length > 1 && (
                  <button type="button" className="danger-btn" aria-label={t('common.remove', { name: shop.name || t('fee.shopDefault', { n: i + 1 }) })} onClick={() => setState((s) => ({ ...s, shops: s.shops.filter((x) => x.id !== shop.id) }))}>
                    <IconMinusCircle />
                  </button>
                )}
              </div>
              <div className="segmented" role="group" aria-label={t('fee.shopRate')}>
                {(['perFrom', 'perTo', 'received'] as const).map((m) => (
                  <button key={m} type="button" aria-pressed={shop.mode === m} onClick={() => updateShop(shop.id, { mode: m })}>
                    {t(`fee.mode.${m}`, { from: state.from, to: state.to })}
                  </button>
                ))}
              </div>
              <div className="inline-rate">
                {shop.mode === 'perFrom' && <span>1 {state.from} =</span>}
                {shop.mode === 'perTo' && <span>1 {state.to} =</span>}
                <input
                  className="input"
                  inputMode="decimal"
                  autoComplete="off"
                  aria-label={t('fee.shopRate')}
                  value={shop.value}
                  onChange={(e) => updateShop(shop.id, { value: e.target.value.slice(0, 20) })}
                />
                <span>{shop.mode === 'perFrom' ? state.to : shop.mode === 'perTo' ? state.from : state.to}</span>
              </div>
              {inverted && (
                <p className="warn" role="alert">
                  {t('fee.inverted')}{' '}
                  <button type="button" className="text-btn" onClick={() => updateShop(shop.id, { value: formatRate(1 / v!, locale) })}>
                    {t('fee.fixInverted')}
                  </button>
                </p>
              )}
            </div>
            {r && (
              <div className="card__pad" style={{ paddingBlockStart: 0 }}>
                <dl className="result-grid">
                  <dt>{t('fee.receive')}</dt>
                  <dd data-testid={`fee-received-${i}`}>{money(r.received, state.to)}</dd>
                  <dt>{t('fee.loss')}</dt>
                  <dd>
                    {money(r.loss, state.to)}
                    {homeValue(r.loss, state.to) && <div className="note" style={{ margin: 0 }}>{homeValue(r.loss, state.to)}</div>}
                  </dd>
                </dl>
                <p className={`hero ${r.lossPercent > 0 ? 'bad' : 'good'}`} style={{ fontSize: 'var(--font-title)' }} data-testid={`fee-pct-${i}`}>
                  {r.lossPercent > 0 ? t('fee.worse', { pct: formatPercent(r.lossPercent, locale) }) : t('fee.better', { pct: formatPercent(Math.abs(r.lossPercent), locale) })}
                </p>
              </div>
            )}
          </section>
        );
      })}

      {canAdd && (
        <div className="card">
          <button type="button" className="add-row" onClick={() => setState((s) => ({ ...s, shops: [...s.shops, { id: newId(), name: '', mode: 'perFrom', value: '' }] }))}>
            <IconPlus /> {t('fee.addShop')}
          </button>
        </div>
      )}

      {sorted.length > 0 && (
        <>
          <h3 className="section-title">{t('fee.compare')}</h3>
          <ol className="list card" data-testid="fee-compare">
            {sorted.map((c) => (
              <li key={c.id} className="row">
                <span className="row__main">
                  <span className="row__code">
                    {c.label} {c.id === bestId && <span className="tag">{t('fee.best')}</span>}
                  </span>
                  <span className="row__name">{formatPercent(c.result.lossPercent, locale)}</span>
                </span>
                <span className="row__amount" style={{ fontSize: 'var(--font-headline)' }}>
                  {money(c.result.received, state.to)}
                </span>
              </li>
            ))}
          </ol>
        </>
      )}
      {!showCard && <p className="note">{t('fee.cardOnlyHome')}</p>}
      {showCard && <p className="note">{t('fee.cardNote')}</p>}
      {rates.stored && <p className="note">{t('fee.disclaimer', { time: formatTime(rates.stored.payload.dataAt, locale, Date.now()) })}</p>}

      <CurrencyPicker
        open={picking !== null}
        title={t('picker.title')}
        onClose={() => setPicking(null)}
        onPick={(code) => {
          setState((s) => (picking === 'from' ? { ...s, from: code } : { ...s, to: code }));
          setPicking(null);
        }}
        recent={converter.codes}
        existing={[state.from, state.to]}
      />
    </div>
  );
}
