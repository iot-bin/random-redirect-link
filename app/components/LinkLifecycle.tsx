'use client';
import { useEffect, useMemo, useState } from 'react';
import { useLocale } from '@/lib/i18n/LocaleProvider';
import { linkState } from '@/lib/link-lifecycle';
import type { LinkRecord } from '@/lib/link-types';
import { ClockIcon } from './Icons';

export function useLifecycleClock() {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const initial = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);
    window.addEventListener('focus', tick);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
      window.removeEventListener('focus', tick);
    };
  }, []);
  return now;
}

export function LifecycleBadge({ record }: { record: LinkRecord }) {
  const { t } = useLocale();
  const now = useLifecycleClock();
  const state = linkState(record, now);
  return (
    <span className={now ? `badge badge-${state}` : 'badge badge-neutral'}>
      {now ? t(`life.${state}`) : '—'}
    </span>
  );
}

function lifecycleEntries(record: LinkRecord) {
  const entries = record.deletedAt
    ? ([
        ['deletedAt', record.deletedAt],
        ['purgeAt', record.purgeAt ? new Date(record.purgeAt * 1000).toISOString() : undefined],
      ] as const)
    : ([
        ['startsAt', record.startsAt],
        ['expiresAt', record.expiresAt],
      ] as const);
  return entries.filter(
    (entry): entry is [(typeof entries)[number][0], string] =>
      Boolean(entry[1]) && Number.isFinite(Date.parse(entry[1] as string)),
  );
}

/** Schedule or recycle-bin dates in Singapore time (UTC+8). */
export function LifecycleDates({
  record,
  compact = false,
}: {
  record: LinkRecord;
  compact?: boolean;
}) {
  const { locale, t } = useLocale();
  const formatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        timeZone: 'Asia/Singapore',
        year: compact ? undefined : 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: compact ? undefined : '2-digit',
      }),
    [compact, locale],
  );
  const entries = lifecycleEntries(record);
  if (!entries.length) return null;
  return (
    <div className={compact ? 'lifecycle-dates is-compact' : 'lifecycle-dates'}>
      {entries.map(([key, value]) => (
        <small key={key} title={`${t(`life.${key}`)} ${value}`}>
          <ClockIcon size={12} />
          <span>{t(`life.${key}`)}</span>
          <span className="lifecycle-date">
            {formatter.format(new Date(value))}
            {compact ? '' : ' UTC+8'}
          </span>
        </small>
      ))}
    </div>
  );
}

export function ScheduleFields({
  id,
  startsAt,
  expiresAt,
  onStart,
  onExpiry,
  disabled = false,
}: {
  id: string;
  startsAt: string;
  expiresAt: string;
  onStart: (value: string) => void;
  onExpiry: (value: string) => void;
  disabled?: boolean;
}) {
  const { t } = useLocale();
  return (
    <fieldset className="schedule-fields" disabled={disabled}>
      <legend className="field-label">{t('life.schedule')}</legend>
      <p className="field-help" id={id + '-help'}>
        {t('life.timeHelp')}
      </p>
      <div className="form-grid">
        {(
          [
            ['startsAt', startsAt, onStart],
            ['expiresAt', expiresAt, onExpiry],
          ] as const
        ).map(([key, value, change]) => (
          <div className="field" key={key}>
            <div className="field-label-row">
              <label className="field-label" htmlFor={id + key}>
                {t(`life.${key}`)}
              </label>
              {value ? (
                <button
                  className="link-button"
                  type="button"
                  aria-label={`${t('life.clear')} ${t(`life.${key}`)}`}
                  onClick={() => change('')}
                >
                  {t('life.clear')}
                </button>
              ) : null}
            </div>
            <input
              id={id + key}
              type="datetime-local"
              step="1"
              value={value}
              aria-describedby={id + '-help'}
              onChange={(event) => change(event.target.value)}
            />
          </div>
        ))}
      </div>
    </fieldset>
  );
}
