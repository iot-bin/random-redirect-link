'use client';

import { useEffect, useRef } from 'react';
import type { LinkBatchAction, LinkBatchFailure } from '@/lib/link-types';
import { translateApiError } from '@/lib/i18n/errors';
import { useLocale } from '@/lib/i18n/LocaleProvider';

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
    <div className="bulk-toolbar" role="region" aria-label={t('manager.bulkRegion')}>
      <div>
        <strong>{t('manager.selectedCount', { count: selectedCount })}</strong>
        <button className="bulk-clear-button" type="button" disabled={disabled} onClick={onClear}>
          {t('manager.clearSelection')}
        </button>
      </div>
      <div className="bulk-actions">
        <button
          className="button button-secondary"
          type="button"
          disabled={disabled}
          hidden={view === 'trash'}
          onClick={() => onAction('enable')}
        >
          {batchAction === 'enable' ? t('manager.enabling') : t('manager.bulkEnable')}
        </button>
        <button
          className="button button-secondary"
          type="button"
          disabled={disabled}
          hidden={view === 'trash'}
          onClick={() => onAction('disable')}
        >
          {batchAction === 'disable' ? t('manager.disabling') : t('manager.bulkDisable')}
        </button>
        <button
          className="button button-danger"
          type="button"
          disabled={disabled}
          hidden={view === 'trash'}
          onClick={() => onAction('delete')}
        >
          {batchAction === 'delete' ? t('manager.deleting') : t('manager.bulkDelete')}
        </button>
        {view === 'trash' ? (
          <button
            className="button button-primary"
            type="button"
            disabled={disabled}
            onClick={() => onAction('restore')}
          >
            {t('life.restore')}
          </button>
        ) : null}
      </div>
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
    <div className="batch-confirmation" role="alert" ref={confirmationRef} tabIndex={-1}>
      <div>
        <strong>{t('manager.batchDeleteReviewTitle')}</strong>
        <p>{targetName}</p>
        <p>{t('manager.batchDeleteConfirm', { count: paths.length })}</p>
        <ul className="batch-path-list">
          {paths.slice(0, PREVIEW_COUNT).map((path) => (
            <li key={path}>{path}</li>
          ))}
        </ul>
        {paths.length > PREVIEW_COUNT ? (
          <p>{t('manager.batchMorePaths', { count: paths.length - PREVIEW_COUNT })}</p>
        ) : null}
      </div>
      <div className="batch-confirmation-actions">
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
          ? 'batch-feedback is-uncertain'
          : hasFailures
            ? 'batch-feedback has-failures'
            : 'batch-feedback is-success'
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
        <button className="bulk-clear-button" type="button" onClick={onDismiss}>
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
            className="button button-secondary"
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
