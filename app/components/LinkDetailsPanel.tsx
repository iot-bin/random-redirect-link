'use client';

import { LifecycleBadge, LifecycleDates, ScheduleFields, useLifecycleClock } from './LinkLifecycle';
import { scheduleInput, toLocalInput } from '@/lib/link-lifecycle';
import { useMemo, useState } from 'react';
import { DropdownSelect } from '@/app/components/DropdownSelect';
import {
  CheckIcon,
  CopyIcon,
  CornerDownRightIcon,
  EditIcon,
  ExternalLinkIcon,
  PowerIcon,
  RestoreIcon,
  TrashIcon,
} from '@/app/components/Icons';
import { QrCode } from './QrCode';
import { buildShortUrl, getLinkTarget } from '@/lib/link-path';
import type { LinkRecord, LinkUpdateInput, PublicApiTarget } from '@/lib/link-types';
import { getSubdomainLengthError, getTargetUrlError } from '@/lib/link-validation';
import { translateValidationError } from '@/lib/i18n/errors';
import { useLocale } from '@/lib/i18n/LocaleProvider';

interface LinkDetailsPanelProps {
  target: PublicApiTarget | null;
  record: LinkRecord;
  deleting: boolean;
  updating: boolean;
  updateError?: string;
  copied: boolean;
  onCopy: (record: LinkRecord) => void;
  onDelete: (record: LinkRecord) => void;
  onUpdate: (record: LinkRecord, update: LinkUpdateInput) => Promise<boolean>;
}

export function LinkDetailsPanel({
  target,
  record,
  deleting,
  updating,
  updateError,
  copied,
  onCopy,
  onDelete,
  onUpdate,
}: LinkDetailsPanelProps) {
  const { locale, t } = useLocale();
  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        timeZone: 'Asia/Singapore',
        timeZoneName: 'short',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
    [locale],
  );
  const [editing, setEditing] = useState(false);
  const now = useLifecycleClock();
  const retentionEnded = Boolean(record.purgeAt && now >= record.purgeAt * 1000);
  const [startsAt, setStartsAt] = useState(toLocalInput(record.startsAt));
  const [expiresAt, setExpiresAt] = useState(toLocalInput(record.expiresAt));
  const [targetUrl, setTargetUrl] = useState(getLinkTarget(record));
  const [statusCode, setStatusCode] = useState<301 | 302>(record.statusCode === 301 ? 301 : 302);
  const [subdomainLength, setSubdomainLength] = useState(String(record.subdomainLength ?? 10));
  const [enabled, setEnabled] = useState(record.enabled !== false);
  const [formError, setFormError] = useState('');

  const canWrite = Boolean(target?.canWrite);
  const busy = updating || deleting;
  const shortUrl = target ? buildShortUrl(target.redirectBaseUrl, record.path) : '';

  function formatDate(value?: string): string {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : dateFormatter.format(date);
  }

  function resetForm() {
    setEditing(false);
    setFormError('');
    setTargetUrl(getLinkTarget(record));
    setStatusCode(record.statusCode === 301 ? 301 : 302);
    setSubdomainLength(String(record.subdomainLength ?? 10));
    setEnabled(record.enabled !== false);
    setStartsAt(toLocalInput(record.startsAt));
    setExpiresAt(toLocalInput(record.expiresAt));
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');

    const normalizedTargetUrl = targetUrl.trim();
    const targetUrlError = getTargetUrlError(normalizedTargetUrl);
    if (targetUrlError) {
      setFormError(translateValidationError(targetUrlError, t));
      return;
    }

    const randomSubdomain = record.randomSubdomain !== false;
    const parsedLength = Number(subdomainLength);
    if (randomSubdomain) {
      const lengthError = getSubdomainLengthError(parsedLength);
      if (lengthError) {
        setFormError(translateValidationError(lengthError, t));
        return;
      }
    }

    let schedule;
    try {
      schedule = scheduleInput(startsAt, expiresAt);
    } catch {
      setFormError(t('life.invalid'));
      return;
    }
    const saved = await onUpdate(record, {
      ...schedule,
      ...(record.deletedAt ? { restore: true } : {}),
      targetUrl: normalizedTargetUrl,
      statusCode,
      ...(randomSubdomain ? { subdomainLength: parsedLength } : {}),
      enabled,
      expectedUpdatedAt: record.updatedAt,
    });

    if (saved) setEditing(false);
  }

  if (editing) {
    return (
      <form className="drawer-panel" onSubmit={handleSave}>
        <div className="drawer-body">
          <div className="details-hero">
            <span className="eyebrow">{t('details.editEyebrow')}</span>
            <h3 className="details-path">{record.path}</h3>
            <p className="muted">{t('details.editDescription')}</p>
          </div>

          <div className="form-stack">
            <div className="field">
              <label className="field-label" htmlFor="edit-target-url">
                {t('details.targetUrl')}
              </label>
              <input
                id="edit-target-url"
                className="mono"
                value={targetUrl}
                onChange={(event) => setTargetUrl(event.target.value)}
                disabled={updating}
                autoComplete="url"
              />
            </div>

            <div className="form-grid">
              <div className="field">
                <span className="field-label">{t('details.statusCode')}</span>
                <DropdownSelect
                  id="edit-status-code"
                  ariaLabel={t('details.statusCode')}
                  value={String(statusCode)}
                  options={[
                    { value: '302', label: t('details.temporaryRedirect') },
                    { value: '301', label: t('details.permanentRedirect') },
                  ]}
                  onChange={(next) => setStatusCode(next === '301' ? 301 : 302)}
                  disabled={updating}
                />
              </div>
              {record.randomSubdomain !== false ? (
                <div className="field">
                  <label className="field-label" htmlFor="edit-subdomain-length">
                    {t('details.subdomainLength')}
                  </label>
                  <input
                    id="edit-subdomain-length"
                    type="number"
                    min="3"
                    max="32"
                    step="1"
                    value={subdomainLength}
                    onChange={(event) => setSubdomainLength(event.target.value)}
                    disabled={updating}
                  />
                </div>
              ) : null}
            </div>

            <ScheduleFields
              id="edit-schedule"
              startsAt={startsAt}
              expiresAt={expiresAt}
              onStart={setStartsAt}
              onExpiry={setExpiresAt}
              disabled={updating}
            />
            {record.deletedAt ? <p className="field-help">{t('life.restoreHelp')}</p> : null}

            <label className="toggle-row">
              <span>
                <strong>{t('details.enableLink')}</strong>
                <small>{t('life.disabledHelp')}</small>
              </span>
              <input
                type="checkbox"
                role="switch"
                className="switch"
                checked={enabled}
                onChange={(event) => setEnabled(event.target.checked)}
                disabled={updating || Boolean(record.deletedAt)}
              />
            </label>

            {updateError ? (
              <div className="alert alert-error" role="alert">
                {updateError}
              </div>
            ) : null}
            {formError ? (
              <div className="alert alert-error" role="alert">
                {formError}
              </div>
            ) : null}
          </div>
        </div>

        <footer className="drawer-footer">
          <button
            className="button button-secondary"
            type="button"
            disabled={updating}
            onClick={resetForm}
          >
            {t('common.cancel')}
          </button>
          <button
            className="button button-primary"
            type="submit"
            disabled={!canWrite || updating || retentionEnded}
          >
            {updating
              ? t('details.saving')
              : record.deletedAt
                ? t('life.restoreEdit')
                : t('details.save')}
          </button>
        </footer>
      </form>
    );
  }

  return (
    <div className="drawer-panel" aria-live="polite">
      <div className="drawer-body">
        <div className="details-hero">
          <LifecycleBadge record={record} />
          <h3 className="details-path">{record.path}</h3>
          <p className="muted">{target?.name ?? t('common.noEnvironment')}</p>
        </div>

        <div className="route">
          <div className="route-row">
            <span className="route-label">{t('details.shortUrl')}</span>
            <div className="route-value">
              <a className="mono" href={shortUrl} target="_blank" rel="noreferrer">
                {shortUrl}
              </a>
              <div className="route-actions">
                <button
                  className={
                    copied ? 'icon-button icon-button-sm is-done' : 'icon-button icon-button-sm'
                  }
                  type="button"
                  onClick={() => onCopy(record)}
                  title={t('details.copy')}
                  aria-label={copied ? t('details.copied') : t('details.copy')}
                >
                  {copied ? <CheckIcon /> : <CopyIcon />}
                </button>
                <a
                  className="icon-button icon-button-sm"
                  href={shortUrl}
                  target="_blank"
                  rel="noreferrer"
                  title={t('details.open')}
                  aria-label={t('details.open')}
                >
                  <ExternalLinkIcon />
                </a>
              </div>
            </div>
          </div>
          <div className="route-row">
            <span className="route-label">
              <CornerDownRightIcon size={13} />
              {t('details.targetUrl')}
            </span>
            <span className="route-value mono break-all">{getLinkTarget(record) || '—'}</span>
          </div>
        </div>

        <LifecycleDates record={record} />

        {updateError ? (
          <div className="alert alert-error" role="alert">
            {updateError}
          </div>
        ) : null}
        {record.deletedAt ? (
          <div className={retentionEnded ? 'alert alert-error' : 'alert alert-info'}>
            {t(retentionEnded ? 'life.retentionEnded' : 'life.restoreHelp')}
          </div>
        ) : null}

        <dl className="props">
          <div>
            <dt>{t('details.mode')}</dt>
            <dd>
              {record.randomSubdomain
                ? t('details.randomMode', { length: record.subdomainLength ?? 10 })
                : t('details.fixedMode')}
            </dd>
          </div>
          <div>
            <dt>{t('details.responseStatus')}</dt>
            <dd>
              <code className="code-chip">{record.statusCode ?? 302}</code>
            </dd>
          </div>
          <div>
            <dt>{t('details.createdAt')}</dt>
            <dd>{formatDate(record.createdAt)}</dd>
          </div>
          <div>
            <dt>{t('details.updatedAt')}</dt>
            <dd>{formatDate(record.updatedAt)}</dd>
          </div>
        </dl>

        {shortUrl && !record.deletedAt ? (
          <QrCode value={shortUrl} fileName={record.path} size={112} />
        ) : null}
      </div>

      {canWrite ? (
        <footer className="drawer-footer">
          {record.deletedAt ? (
            <>
              <button
                className="button button-secondary"
                type="button"
                disabled={!canWrite || busy || retentionEnded}
                onClick={() => setEditing(true)}
              >
                <EditIcon />
                {t('life.restoreEdit')}
              </button>
              <button
                className="button button-primary"
                type="button"
                disabled={!canWrite || busy || retentionEnded}
                onClick={() =>
                  void onUpdate(record, { restore: true, expectedUpdatedAt: record.updatedAt })
                }
              >
                <RestoreIcon />
                {t('life.restore')}
              </button>
            </>
          ) : (
            <>
              <button
                className="button button-danger-ghost"
                type="button"
                onClick={() => onDelete(record)}
                disabled={!canWrite || busy || retentionEnded}
                title={t('details.deleteDescription')}
              >
                <TrashIcon />
                {deleting ? t('details.deleting') : t('details.delete')}
              </button>
              <span className="spacer" />
              <button
                className="button button-secondary"
                type="button"
                disabled={!canWrite || busy || retentionEnded}
                title={
                  record.enabled === false
                    ? t('details.enableDescription')
                    : t('details.disableDescription')
                }
                onClick={() =>
                  void onUpdate(record, {
                    enabled: record.enabled === false,
                    expectedUpdatedAt: record.updatedAt,
                  })
                }
              >
                <PowerIcon />
                {updating
                  ? t('details.updating')
                  : record.enabled === false
                    ? t('details.enableLink')
                    : t('details.disableLink')}
              </button>
              <button
                className="button button-primary"
                type="button"
                onClick={() => setEditing(true)}
                disabled={!canWrite || busy || retentionEnded}
              >
                <EditIcon />
                {t('details.edit')}
              </button>
            </>
          )}
        </footer>
      ) : null}
    </div>
  );
}
