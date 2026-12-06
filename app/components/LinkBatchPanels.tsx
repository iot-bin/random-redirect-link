'use client';

import { useEffect, useRef } from 'react';
import type { LinkBatchAction, LinkBatchFailure } from '@/lib/link-types';
import { translateApiError } from '@/lib/i18n/errors';
import { useLocale } from '@/lib/i18n/LocaleProvider';
import { CloseIcon, PowerIcon, RestoreIcon, TrashIcon } from './Icons';

export type BatchFeedback =
  | {
      kind: 'result';
      action: LinkBatchAction;
      succeededCount: number;
      failed: LinkBatchFailure[];
    }
  | {
      kind: 'uncertain';
      action: LinkBatchAction;
      requestedCount: number;
    };

const PREVIEW_COUNT = 5;

export function LinkBulkToolbar({
  view,
  selectedCount,
  batchAction,
  disabled,
  onClear,
  onAction,
}: {
  view: 'links' | 'trash';
  selectedCount: number;
  batchAction: LinkBatchAction | null;
  disabled: boolean;
  onClear: () => void;
  onAction: (action: LinkBatchAction) => void;
}) {
  const { t } = useLocale();
  return (
    <div className="bulk-bar" role="region" aria-label={t('manager.bulkRegion')}>
      <strong className="bulk-count">{t('manager.selectedCount', { count: selectedCount })}</strong>
      <span className="bulk-divider" aria-hidden="true" />
      {view === 'trash' ? (
        <button
          className="button button-sm button-on-dark"
          type="button"
          disabled={disabled}
          onClick={() => onAction('restore')}
        >
          <RestoreIcon />
          {t('life.restore')}
        </button>
      ) : (
        <>
          <button
            className="button button-sm button-on-dark"
            type="button"
            disabled={disabled}
            onClick={() => onAction('enable')}
          >
            <PowerIcon />
            {batchAction === 'enable' ? t('manager.enabling') : t('manager.bulkEnable')}
          </button>
          <button
            className="button button-sm button-on-dark"
            type="button"
            disabled={disabled}
            onClick={() => onAction('disable')}
          >
            <PowerIcon />
            {batchAction === 'disable' ? t('manager.disabling') : t('manager.bulkDisable')}
          </button>
          <button
            className="button button-sm button-on-dark is-danger"
            type="button"
            disabled={disabled}
            onClick={() => onAction('delete')}
          >
            <TrashIcon />
            {batchAction === 'delete' ? t('manager.deleting') : t('manager.bulkDelete')}
          </button>
        </>
      )}
      <button
        className="icon-button icon-button-sm button-on-dark"
        type="button"
        disabled={disabled}
        onClick={onClear}
        aria-label={t('manager.clearSelection')}
        title={t('manager.clearSelection')}
      >
        <CloseIcon />
      </button>
    </div>
  );
}

export function LinkBatchDeleteConfirmation({
  targetName,
  paths,
  onConfirm,
  onCancel,
}: {
  targetName?: string;
  paths: string[];
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useLocale();
  const confirmationRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    confirmationRef.current?.scrollIntoView({
      behavior: reducedMotion ? 'instant' : 'smooth',
      block: 'center',
    });
    confirmationRef.current?.focus({ preventScroll: true });
  }, [paths.length]);

  return (
    <div className="confirm-box" role="alert" ref={confirmationRef} tabIndex={-1}>
      <div>
        <strong>{t('manager.batchDeleteReviewTitle')}</strong>
        <p>
          {targetName ? <span className="tag">{targetName}</span> : null}{' '}
          {t('manager.batchDeleteConfirm', { count: paths.length })}
        </p>
        <ul className="batch-path-list">
          {paths.slice(0, PREVIEW_COUNT).map((path) => (
            <li key={path}>{path}</li>
          ))}
        </ul>
        {paths.length > PREVIEW_COUNT ? (
          <p>{t('manager.batchMorePaths', { count: paths.length - PREVIEW_COUNT })}</p>
        ) : null}
      </div>
      <div className="button-row">
        <button className="button button-danger" type="button" onClick={onConfirm}>
          {t('manager.batchConfirmDelete')}
        </button>
        <button className="button button-secondary" type="button" onClick={onCancel}>
          {t('common.cancel')}
        </button>
      </div>
    </div>
  );
}

export function LinkBatchFeedback({
  feedback,
  retryDisabled,
  onDismiss,
  onRetry,
}: {
  feedback: BatchFeedback;
  retryDisabled: boolean;
  onDismiss: () => void;
  onRetry: (action: LinkBatchAction, paths: string[]) => void;
}) {
  const { t } = useLocale();
  const hasFailures = feedback.kind === 'result' && feedback.failed.length > 0;

  function actionLabel(action: LinkBatchAction) {
    if (action === 'restore') return t('life.restore');
    if (action === 'enable') return t('manager.actionEnable');
    if (action === 'disable') return t('manager.actionDisable');
    return t('manager.actionDelete');
  }

  return (
    <div
      className={
        feedback.kind === 'uncertain'
          ? 'alert alert-warning batch-feedback'
          : hasFailures
            ? 'alert alert-error batch-feedback'
            : 'alert alert-success batch-feedback'
      }
      role={feedback.kind === 'uncertain' || hasFailures ? 'alert' : 'status'}
    >
      <div className="batch-feedback-heading">
        <div>
          <strong>
            {feedback.kind === 'uncertain'
              ? t('manager.batchUnknownTitle')
              : t('manager.batchResultTitle', { action: actionLabel(feedback.action) })}
          </strong>
          <p>
            {feedback.kind === 'uncertain'
              ? t('manager.batchUnknownDescription', { count: feedback.requestedCount })
              : t('manager.batchResultSummary', {
                  succeeded: feedback.succeededCount,
                  failed: feedback.failed.length,
                })}
          </p>
        </div>
        <button className="link-button" type="button" onClick={onDismiss}>
          {t('manager.batchDismiss')}
        </button>
      </div>

      {feedback.kind === 'result' && hasFailures ? (
        <>
          <ul className="batch-failure-list">
            {feedback.failed.slice(0, PREVIEW_COUNT).map((failure) => (
              <li key={failure.path}>
                <code>{failure.path}</code>
                <span>{translateApiError(failure, t, 'manager.batchFailed')}</span>
              </li>
            ))}
          </ul>
          {feedback.failed.length > PREVIEW_COUNT ? (
            <p>
              {t('manager.batchMoreFailures', {
                count: feedback.failed.length - PREVIEW_COUNT,
              })}
            </p>
          ) : null}
          <button
            className="button button-secondary button-sm"
            type="button"
            disabled={retryDisabled}
            onClick={() =>
              onRetry(
                feedback.action,
                feedback.failed.map((failure) => failure.path),
              )
            }
          >
            {t('manager.batchRetryFailed')}
          </button>
        </>
      ) : null}
    </div>
  );
}
