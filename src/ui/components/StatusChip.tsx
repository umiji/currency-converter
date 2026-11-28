// レートの状態の札（設計書 9.4 節）。普段・オフライン・古い の 3 段。色だけに頼らず、印と文字で区別する。
import type { ReactElement } from 'react';
import { useI18n } from '../../i18n';
import { isStale } from '../../core/rates';
import type { RatesState } from '../../state/useRates';
import { IconWarn } from './icons';

export function formatTime(ms: number, locale: string, now: number, withTz = false): string {
  const d = new Date(ms);
  const sameDay = new Date(now).toDateString() === d.toDateString();
  return new Intl.DateTimeFormat(locale, {
    ...(sameDay ? { hour: '2-digit', minute: '2-digit' } : { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
    ...(withTz ? { timeZoneName: 'short' } : {}),
  }).format(d);
}

export function StatusChip({ rates }: { rates: RatesState }): ReactElement {
  const { t, locale } = useI18n();
  const now = Date.now();
  let text: string;
  let cls = 'status';
  let warn = false;
  if (!rates.stored) {
    // 取得中でなければ「取得中」とは出さない。失敗の理由で文言を分ける
    if (rates.refreshing || rates.lastResult === 'none') text = t('status.loading');
    else if (rates.lastResult === 'offline') text = t('status.noRates');
    else {
      text = t('status.failed');
      warn = true;
    }
  } else {
    const time = formatTime(rates.stored.payload.dataAt, locale, now, true);
    if (isStale(rates.stored, now)) {
      text = t('status.stale', { time });
      cls += ' status--stale';
      warn = true;
    } else if (rates.connectivity === 'offline') {
      text = t('status.offline', { time });
      cls += ' status--offline';
    } else {
      text = t('status.asOf', { time });
    }
  }
  return (
    <span className={cls} role="status" aria-live="polite" data-testid="rate-status">
      {warn && <IconWarn />}
      {text}
    </span>
  );
}
