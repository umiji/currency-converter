// グラフのタブ（R-CHART、設計書 4.4・9.4 節）。描くのは uPlot。指の操作は自前で扱う。
import { useEffect, useId, useMemo, useRef, useState, type ReactElement } from 'react';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { useI18n } from '../../i18n';
import { useApp } from '../../state/AppContext';
import { useHistory } from '../../state/useHistory';
import { CHART_RANGES, type ChartRange } from '../../core/entitlements';
import { isShorterThan, sliceRange, stats, type Point } from '../../core/history';
import { formatPercent, formatRate } from '../../core/format';
import { CurrencyMark } from '../components/CurrencyMark';
import { CurrencyPicker } from '../components/CurrencyPicker';
import { IconLock, IconSwap } from '../components/icons';

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';
}

function formatDate(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));
}

function LineChart({ points, onHover, locale }: { points: Point[]; onHover: (p: Point | undefined) => void; locale: string }): ReactElement {
  const ref = useRef<HTMLDivElement>(null);
  const plot = useRef<uPlot | undefined>(undefined);
  const [scheme, setScheme] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const on = (): void => setScheme(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el || points.length < 2) return;
    const xs = points.map((p) => Date.parse(`${p.date}T00:00:00Z`) / 1000);
    const ys = points.map((p) => p.rate);
    const accent = cssVar('--color-accent');
    const grid = cssVar('--color-separator');
    const label = cssVar('--color-label-tertiary');
    const opts: uPlot.Options = {
      width: el.clientWidth,
      height: 240,
      legend: { show: false },
      cursor: { drag: { x: false, y: false }, points: { size: 8, fill: accent }, y: false },
      scales: { x: { time: true } },
      axes: [
        { stroke: label, grid: { show: false }, ticks: { show: false }, size: 40, font: '11px system-ui' },
        { stroke: label, grid: { stroke: grid, width: 0.5 }, ticks: { show: false }, size: 64, font: '11px system-ui', side: 1, values: (_u, vals) => vals.map((v) => formatRate(v, locale)) },
      ],
      series: [{}, { stroke: accent, width: 2, fill: `${accent}22`, points: { show: false } }],
    };
    plot.current = new uPlot(opts, [xs, ys], el);
    const ro = new ResizeObserver(() => plot.current?.setSize({ width: el.clientWidth, height: 240 }));
    ro.observe(el);
    return () => {
      ro.disconnect();
      plot.current?.destroy();
      plot.current = undefined;
    };
  }, [points, scheme, locale]);

  const pick = (clientX: number): void => {
    const u = plot.current;
    const el = ref.current;
    if (!u || !el) return;
    const left = clientX - u.over.getBoundingClientRect().left;
    const idx = u.posToIdx(Math.max(0, Math.min(left, u.over.clientWidth)));
    const p = points[idx];
    if (!p) return;
    u.setCursor({ left: u.valToPos(Date.parse(`${p.date}T00:00:00Z`) / 1000, 'x'), top: u.valToPos(p.rate, 'y') });
    onHover(p);
  };

  return (
    <div
      ref={ref}
      className="chart"
      onPointerDown={(e) => pick(e.clientX)}
      onPointerMove={(e) => (e.pointerType === 'mouse' || e.buttons > 0 || e.pressure > 0 ? pick(e.clientX) : undefined)}
      onPointerUp={() => onHover(undefined)}
      onPointerLeave={() => onHover(undefined)}
      onPointerCancel={() => onHover(undefined)}
    />
  );
}

export function ChartTab(): ReactElement {
  const { t, locale } = useI18n();
  const { converter, entitlements, settings } = useApp();
  const [from, setFrom] = useState(() => (converter.codes.find((c) => c !== settings.home) ?? 'USD') as string);
  const [to, setTo] = useState(() => (settings.home !== from ? settings.home : 'EUR') as string);
  const [range, setRange] = useState<ChartRange>('1m');
  const [picking, setPicking] = useState<'from' | 'to' | null>(null);
  const [hover, setHover] = useState<Point>();
  const summaryId = useId();
  const history = useHistory(from, to);
  const today = new Date().toISOString().slice(0, 10);
  const points = useMemo(() => sliceRange(history.points, range, today), [history.points, range, today]);
  const s = stats(points);
  const shown = hover ?? s?.last;

  const summary = s
    ? t('chart.summary', {
        pair: `${from}→${to}`,
        range: t(`chart.range.${range}`),
        high: formatRate(s.high.rate, locale),
        low: formatRate(s.low.rate, locale),
        change: formatPercent(s.changePercent, locale),
      })
    : '';

  return (
    <div className="content">
      <div className="pair" style={{ marginBlock: 'var(--space-3)' }}>
        <button type="button" className="pair__btn" onClick={() => setPicking('from')} aria-label={`1 ${from}`}>
          <CurrencyMark code={from} locale={locale} className="fx__symbol" />
          1 {from}
        </button>
        <button
          type="button"
          className="icon-btn"
          aria-label={t('chart.swap')}
          onClick={() => {
            setFrom(to);
            setTo(from);
          }}
        >
          <IconSwap />
        </button>
        <button type="button" className="pair__btn" onClick={() => setPicking('to')} aria-label={to}>
          <CurrencyMark code={to} locale={locale} className="fx__symbol" />
          {to}
        </button>
      </div>

      <section className="card card__pad" aria-describedby={summary ? summaryId : undefined}>
        {summary && (
          <p id={summaryId} className="sr-only">
            {summary}
          </p>
        )}
        <div className="hero num" data-testid="chart-value">
          {shown ? formatRate(shown.rate, locale) : t('common.dash')}
        </div>
        <div className="note" style={{ margin: 0 }}>
          {shown && formatDate(shown.date, locale)}
          {!hover && s && (
            <>
              {' · '}
              <span className={s.changePercent >= 0 ? 'good' : 'bad'}>
                {s.changePercent >= 0 ? '▲' : '▼'} {formatPercent(Math.abs(s.changePercent), locale)}
              </span>
            </>
          )}
        </div>
        {history.status === 'loading' && points.length === 0 && <p className="note">{t('chart.loading')}</p>}
        {history.status === 'offlineNoData' && <p className="warn">{t('chart.offlineNoData')}</p>}
        {history.status === 'error' && points.length === 0 && <p className="warn">{t('chart.error')}</p>}
        {points.length >= 2 && <LineChart points={points} onHover={setHover} locale={locale} />}
      </section>

      <div className="segmented segmented--compact" role="group" aria-label={t('tab.chart')}>
        {CHART_RANGES.map((r) => {
          const allowed = entitlements.chartRangeAllowed(r);
          return (
            <button key={r} type="button" aria-pressed={range === r} disabled={!allowed} title={allowed ? undefined : t('chart.proLocked')} onClick={() => setRange(r)}>
              {!allowed && <IconLock />}
              {t(`chart.range.${r}`)}
            </button>
          );
        })}
      </div>

      {s && (
        <dl className="stats card card__pad">
          <div>
            <dt>{t('chart.high')}</dt>
            <dd>{formatRate(s.high.rate, locale)}</dd>
          </div>
          <div>
            <dt>{t('chart.low')}</dt>
            <dd>{formatRate(s.low.rate, locale)}</dd>
          </div>
          <div>
            <dt>{t('chart.change')}</dt>
            <dd className={s.changePercent >= 0 ? 'good' : 'bad'}>{formatPercent(s.changePercent, locale)}</dd>
          </div>
        </dl>
      )}
      {points[0] && isShorterThan(history.points, range, today) && <p className="note">{t('chart.dataFrom', { date: formatDate(points[0].date, locale) })}</p>}
      {history.fetchedAt && history.points.length > 0 && (
        <p className="note">{t('chart.asOf', { date: formatDate(history.points[history.points.length - 1]!.date, locale) })}</p>
      )}
      <p className="note">{t('chart.source')}</p>

      <CurrencyPicker
        open={picking !== null}
        title={t('picker.title')}
        onClose={() => setPicking(null)}
        onPick={(code) => {
          if (picking === 'from') setFrom(code);
          else setTo(code);
          setPicking(null);
        }}
        recent={converter.codes}
        existing={[from, to]}
      />
    </div>
  );
}
