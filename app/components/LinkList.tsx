'use client';

import { LifecycleBadge, LifecycleDates } from './LinkLifecycle';
import { useEffect, useMemo, useRef, type MouseEvent } from 'react';
import { CheckIcon, CopyIcon, ExternalLinkIcon, LinkIcon } from '@/app/components/Icons';
import { buildShortUrl, getLinkTarget } from '@/lib/link-path';
import type { LinkRecord } from '@/lib/link-types';
import { useLocale } from '@/lib/i18n/LocaleProvider';

interface LinkListProps {
  items: LinkRecord[];
  redirectBaseUrl: string;
  selectedPath?: string;
  copiedPath?: string;
  loading: boolean;
  emptyMessage: string;
  selectedPaths: string[];
  onSelect: (record: LinkRecord) => void;
  onCopy: (record: LinkRecord) => void;
  onToggleSelection: (path: string) => void;
  onToggleAll: () => void;
  selectionDisabled?: boolean;
}

function SelectionCheckbox({
  checked,
  disabled,
  indeterminate = false,
  label,
  onChange,
}: {
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  label: string;
  onChange: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = indeterminate;
  }, [indeterminate]);
  return (
    <input
      ref={inputRef}
      className="checkbox"
      type="checkbox"
      disabled={disabled}
      checked={checked}
      aria-label={label}
      onChange={onChange}
    />
  );
}

function LinkActions({
  record,
  shortUrl,
  copied,
  onCopy,
}: {
  record: LinkRecord;
  shortUrl: string;
  copied: boolean;
  onCopy: (record: LinkRecord) => void;
}) {
  const { t } = useLocale();
  return (
    <div className="row-actions">
      <button
        className={copied ? 'icon-button icon-button-sm is-done' : 'icon-button icon-button-sm'}
        type="button"
        title={t('list.copy')}
        aria-label={t('list.copyFor', { path: record.path })}
        onClick={() => onCopy(record)}
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
      </button>
      <a
        className="icon-button icon-button-sm"
        href={shortUrl}
        target="_blank"
        rel="noreferrer"
        title={t('list.open')}
        aria-label={t('list.openFor', { path: record.path })}
      >
        <ExternalLinkIcon />
      </a>
    </div>
  );
}

function LinkMeta({ record }: { record: LinkRecord }) {
  const { t } = useLocale();
  const mode =
    record.randomSubdomain === false
      ? t('details.fixedMode')
      : t('details.randomMode', { length: record.subdomainLength ?? 10 });
  return (
    <span className="link-meta">
      {mode}
      {record.statusCode === 301 ? <span className="link-meta-code">301</span> : null}
    </span>
  );
}

/** Lets a click anywhere on a row open it, without hijacking its controls. */
function rowClick(event: MouseEvent<HTMLElement>, open: () => void) {
  if ((event.target as HTMLElement).closest('a, button, input, label')) return;
  if (window.getSelection()?.toString()) return;
  open();
}

export function LinkList({
  items,
  redirectBaseUrl,
  selectedPath,
  copiedPath,
  loading,
  emptyMessage,
  selectedPaths,
  onSelect,
  onCopy,
  onToggleSelection,
  onToggleAll,
  selectionDisabled = false,
}: LinkListProps) {
  const { locale, t } = useLocale();
  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        timeZone: 'Asia/Singapore',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }),
    [locale],
  );

  function formatDate(value?: string): string {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : dateFormatter.format(date);
  }

  if (loading && items.length === 0) {
    return (
      <div className="table-skeleton" role="status" aria-label={t('list.loading')}>
        {Array.from({ length: 5 }, (_, index) => (
          <div className="table-skeleton-row" key={index} aria-hidden="true">
            <span className="skeleton" />
            <span className="skeleton" />
            <span className="skeleton" />
            <span className="skeleton" />
          </div>
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="empty-state">
        <span className="empty-state-icon">
          <LinkIcon size={20} />
        </span>
        <h3>{t('list.emptyTitle')}</h3>
        <p>{emptyMessage}</p>
      </div>
    );
  }

  const selectedPathSet = new Set(selectedPaths);
  const allSelected = items.every((record) => selectedPathSet.has(record.path));
  const someSelected = items.some((record) => selectedPathSet.has(record.path));

  return (
    <div className={loading ? 'link-list is-loading' : 'link-list'}>
      <div className="table-wrap link-table-wrap">
        <table className="table link-table">
          <caption className="sr-only">{t('list.caption')}</caption>
          <thead>
            <tr>
              <th scope="col" className="col-check">
                <SelectionCheckbox
                  disabled={selectionDisabled}
                  checked={allSelected}
                  indeterminate={someSelected && !allSelected}
                  label={t('list.selectAll')}
                  onChange={onToggleAll}
                />
              </th>
              <th scope="col">{t('list.path')}</th>
              <th scope="col">{t('list.target')}</th>
              <th scope="col">{t('list.status')}</th>
              <th scope="col" className="col-date">
                {t('list.updatedAt')} <span className="th-hint">UTC+8</span>
              </th>
              <th scope="col" className="col-actions">
                <span className="sr-only">{t('common.actions')}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((record) => {
              const shortUrl = buildShortUrl(redirectBaseUrl, record.path);
              const checked = selectedPathSet.has(record.path);
              const className = [
                'is-clickable',
                record.path === selectedPath ? 'is-current' : '',
                checked ? 'is-checked' : '',
              ]
                .filter(Boolean)
                .join(' ');
              return (
                <tr
                  key={record.path}
                  className={className}
                  onClick={(event) => rowClick(event, () => onSelect(record))}
                >
                  <td className="col-check">
                    <SelectionCheckbox
                      disabled={selectionDisabled}
                      checked={checked}
                      label={t('list.selectOne', { path: record.path })}
                      onChange={() => onToggleSelection(record.path)}
                    />
                  </td>
                  <td className="col-path">
                    <button
                      className="link-path"
                      type="button"
                      onClick={() => onSelect(record)}
                      title={t('list.viewDetailsFor', { path: record.path })}
                    >
                      {record.path}
                    </button>
                    <LinkMeta record={record} />
                  </td>
                  <td className="col-target">
                    <span className="link-target" title={getLinkTarget(record)}>
                      {getLinkTarget(record) || '—'}
                    </span>
                  </td>
                  <td className="col-status">
                    <LifecycleBadge record={record} />
                    <LifecycleDates record={record} compact />
                  </td>
                  <td className="col-date" title={record.updatedAt ?? record.createdAt}>
                    {formatDate(record.updatedAt ?? record.createdAt)}
                  </td>
                  <td className="col-actions">
                    <LinkActions
                      record={record}
                      shortUrl={shortUrl}
                      copied={copiedPath === record.path}
                      onCopy={onCopy}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="link-cards">
        {items.map((record) => {
          const shortUrl = buildShortUrl(redirectBaseUrl, record.path);
          const checked = selectedPathSet.has(record.path);
          return (
            <li
              key={record.path}
              className={
                record.path === selectedPath || checked ? 'link-card is-current' : 'link-card'
              }
              onClick={(event) => rowClick(event, () => onSelect(record))}
            >
              <div className="link-card-top">
                <SelectionCheckbox
                  disabled={selectionDisabled}
                  checked={checked}
                  label={t('list.selectOne', { path: record.path })}
                  onChange={() => onToggleSelection(record.path)}
                />
                <button className="link-path" type="button" onClick={() => onSelect(record)}>
                  {record.path}
                </button>
                <LifecycleBadge record={record} />
              </div>
              <span className="link-target">{getLinkTarget(record) || '—'}</span>
              <LifecycleDates record={record} compact />
              <div className="link-card-bottom">
                <span className="link-meta">
                  {formatDate(record.updatedAt ?? record.createdAt)}
                </span>
                <LinkActions
                  record={record}
                  shortUrl={shortUrl}
                  copied={copiedPath === record.path}
                  onCopy={onCopy}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
