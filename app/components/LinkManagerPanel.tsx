'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshIcon } from '@/app/components/Icons';
import { DetailsDrawer } from '@/app/components/DetailsDrawer';
import { LinkDetailsPanel } from '@/app/components/LinkDetailsPanel';
import { LinkList } from '@/app/components/LinkList';
import {
  LinkBatchDeleteConfirmation,
  LinkBatchFeedback,
  LinkBulkToolbar,
  type BatchFeedback,
} from '@/app/components/LinkBatchPanels';
import { LinkPagination } from '@/app/components/LinkPagination';
import {
  LinkSearchForm,
  defaultSearchOptions,
  type SearchOptions,
} from '@/app/components/LinkSearchForm';
import { isLinkRecord, parseLinkBatchResponse, parseLinkListResponse } from '@/lib/link-contracts';
import {
  buildShortUrl,
  encodeLinkPath,
  getLinkPathError,
  normalizeLinkPath,
  normalizeLinkPrefix,
} from '@/lib/link-path';
import type {
  LinkBatchAction,
  LinkListResponse,
  LinkRecord,
  LinkUpdateInput,
  PublicApiTarget,
} from '@/lib/link-types';
import { translateApiError, translateValidationError } from '@/lib/i18n/errors';
import { useLocale } from '@/lib/i18n/LocaleProvider';
import type { PageSize } from '@/lib/console-preferences';

interface LinkManagerPanelProps {
  target: PublicApiTarget | null;
  pageSize: PageSize;
  initialPath?: string;
  view?: 'links' | 'trash';
}

export function LinkManagerPanel({
  target,
  pageSize,
  initialPath = '',
  view = 'links',
}: LinkManagerPanelProps) {
  const { t } = useLocale();
  const tRef = useRef(t);
  const [searchInput, setSearchInput] = useState(initialPath);
  const [activePrefix, setActivePrefix] = useState('');
  const [searchOptions, setSearchOptions] = useState(defaultSearchOptions);
  const activeOptionsRef = useRef(defaultSearchOptions);
  const listRequestRef = useRef(0);
  const [items, setItems] = useState<LinkRecord[]>([]);
  const [selectedRecord, setSelectedRecord] = useState<LinkRecord | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [cursorStack, setCursorStack] = useState<Array<string | null>>([null]);
  const [listLoading, setListLoading] = useState(false);
  const [updatingPath, setUpdatingPath] = useState('');
  const [batchAction, setBatchAction] = useState<LinkBatchAction | null>(null);
  const [batchFeedback, setBatchFeedback] = useState<BatchFeedback | null>(null);
  const [pendingDeletePaths, setPendingDeletePaths] = useState<string[]>([]);
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [listError, setListError] = useState('');
  const [searchError, setSearchError] = useState('');
  const [notice, setNotice] = useState('');
  const [copiedPath, setCopiedPath] = useState('');
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const showRecord = useCallback((record: LinkRecord) => {
    setSelectedRecord(record);
  }, []);

  const requestPage = useCallback(
    async (
      cursor: string | null,
      prefix: string,
      signal?: AbortSignal,
      options: SearchOptions = activeOptionsRef.current,
    ): Promise<LinkListResponse | null> => {
      const requestId = ++listRequestRef.current;
      if (!target) {
        setItems([]);
        setNextCursor(null);
        setListError(tRef.current('common.chooseEnvironment'));
        return null;
      }

      setListLoading(true);
      setListError('');

      const query = new URLSearchParams({
        targetId: target.id,
        limit: String(pageSize),
        view,
      });
      if (cursor) query.set('cursor', cursor);
      if (prefix) query.set('q', prefix);
      for (const [key, value] of Object.entries(options)) query.set(key, value);

      try {
        const response = await fetch(`/api/links?${query.toString()}`, {
          cache: 'no-store',
          signal,
        });
        const payload: unknown = await response.json().catch(() => ({}));
        if (signal?.aborted || requestId !== listRequestRef.current) return null;

        if (!response.ok) {
          setListError(translateApiError(payload, tRef.current, 'manager.listLoadFailed'));
          return null;
        }

        const result = parseLinkListResponse(payload);
        if (!result) {
          setListError(tRef.current('manager.invalidList'));
          return null;
        }

        setItems(result.items);
        setNextCursor(result.nextCursor);
        setSelectedPaths([]);
        setPendingDeletePaths([]);
        return result;
      } catch (requestError) {
        if (signal?.aborted || requestId !== listRequestRef.current) return null;
        if (requestError instanceof Error && requestError.name === 'AbortError') {
          return null;
        }
        setListError(tRef.current('common.networkError'));
        return null;
      } finally {
        if (requestId === listRequestRef.current) setListLoading(false);
      }
    },
    [pageSize, target, view],
  );

  const lookupExact = useCallback(
    async (input: string, signal?: AbortSignal) => {
      const path = normalizeLinkPath(input);
      const pathError = getLinkPathError(path);

      setSearchError('');
      setNotice('');

      if (!target) {
        setSearchError(tRef.current('common.chooseEnvironment'));
        return;
      }
      if (pathError) {
        setSearchError(translateValidationError(pathError, tRef.current));
        return;
      }

      try {
        const response = await fetch(
          `/api/links/${encodeLinkPath(path)}?targetId=${encodeURIComponent(target.id)}`,
          { cache: 'no-store', signal },
        );
        const payload: unknown = await response.json().catch(() => ({}));

        if (!response.ok) {
          setSearchError(translateApiError(payload, tRef.current, 'manager.queryFailed'));
          return;
        }
        if (!isLinkRecord(payload)) {
          setSearchError(tRef.current('manager.invalidRecord'));
          return;
        }

        showRecord(payload);
        setSearchInput(path);
      } catch (requestError) {
        if (requestError instanceof Error && requestError.name === 'AbortError') return;
        setSearchError(tRef.current('common.networkError'));
      }
    },
    [showRecord, target],
  );

  useEffect(() => {
    const controller = new AbortController();
    const listRequests = listRequestRef;
    const timerId = window.setTimeout(() => {
      setSelectedRecord(null);
      setSelectedPaths([]);
      activeOptionsRef.current = defaultSearchOptions;
      setSearchOptions(defaultSearchOptions);
      setActivePrefix('');
      setSearchInput(initialPath);
      setCursorStack([null]);
      void requestPage(null, '', controller.signal);
      if (initialPath) void lookupExact(initialPath, controller.signal);
    }, 0);

    return () => {
      window.clearTimeout(timerId);
      controller.abort();
      // Invalidate any page request still in flight for the previous target or view.
      ++listRequests.current;
    };
  }, [initialPath, lookupExact, requestPage]);

  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    },
    [],
  );

  async function applyPrefix(reset = false) {
    const options = reset ? defaultSearchOptions : searchOptions;
    let prefix = reset ? '' : searchInput.trim();
    if (options.match === 'prefix') prefix = normalizeLinkPrefix(prefix);
    if (options.match === 'exact') prefix = normalizeLinkPath(prefix);

    setSearchError('');
    setNotice('');

    if (prefix.length > 512 || /[\u0000-\u001f\u007f]/.test(prefix)) {
      setSearchError(t('manager.invalidSearch'));
      return;
    }

    const result = await requestPage(null, prefix, undefined, options);
    if (!result) return;

    activeOptionsRef.current = options;
    setSearchOptions(options);
    setActivePrefix(prefix);
    setSearchInput(prefix);
    setCursorStack([null]);
  }

  async function handlePreviousPage() {
    if (cursorStack.length <= 1) return;

    const previousCursor = cursorStack[cursorStack.length - 2] ?? null;
    const result = await requestPage(previousCursor, activePrefix);
    if (result) setCursorStack((current) => current.slice(0, -1));
  }

  async function handleNextPage() {
    if (!nextCursor) return;

    const cursor = nextCursor;
    const result = await requestPage(cursor, activePrefix);
    if (result) setCursorStack((current) => [...current, cursor]);
  }

  async function copyShortUrl(record: LinkRecord) {
    if (!target) return;

    try {
      await navigator.clipboard.writeText(buildShortUrl(target.redirectBaseUrl, record.path));
      setCopiedPath(record.path);
      setNotice(t('manager.copiedNotice', { path: record.path }));
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedPath('');
        setNotice('');
      }, 1_800);
    } catch {
      setSearchError(t('manager.copyFailed'));
    }
  }

  async function updateLink(record: LinkRecord, update: LinkUpdateInput): Promise<boolean> {
    if (!target?.canWrite) return false;

    setUpdatingPath(record.path);
    setSearchError('');
    setNotice('');

    try {
      const response = await fetch(
        `/api/links/${encodeLinkPath(record.path)}?targetId=${encodeURIComponent(target.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetId: target.id, ...update }),
        },
      );
      const payload: unknown = await response.json().catch(() => ({}));

      if (!response.ok) {
        setSearchError(translateApiError(payload, t, 'manager.updateFailed'));
        return false;
      }
      if (!isLinkRecord(payload)) {
        setSearchError(t('manager.invalidUpdate'));
        return false;
      }

      const updatedRecord = payload;
      if (update.restore) {
        setSelectedRecord(null);
        await requestPage(cursorStack[cursorStack.length - 1] ?? null, activePrefix);
        if (view === 'trash')
          setItems((current) => current.filter((item) => item.path !== record.path));
        setNotice(t('life.restored', { path: record.path }));
        return true;
      }
      setItems((current) =>
        current.map((item) => (item.path === updatedRecord.path ? updatedRecord : item)),
      );
      setSelectedRecord((current) =>
        current?.path === updatedRecord.path ? updatedRecord : current,
      );
      await requestPage(cursorStack[cursorStack.length - 1] ?? null, activePrefix);
      setNotice(t('manager.updatedNotice', { path: updatedRecord.path }));
      return true;
    } catch {
      setSearchError(t('common.networkError'));
      return false;
    } finally {
      setUpdatingPath('');
    }
  }

  function toggleSelection(path: string) {
    if (!target?.canWrite) return;
    setPendingDeletePaths([]);
    setSelectedPaths((current) =>
      current.includes(path) ? current.filter((item) => item !== path) : [...current, path],
    );
  }

  function toggleAllVisible() {
    if (!target?.canWrite) return;
    setPendingDeletePaths([]);
    const visiblePaths = items.map((record) => record.path);
    const allSelected = visiblePaths.every((path) => selectedPaths.includes(path));
    setSelectedPaths(allSelected ? [] : visiblePaths);
  }

  async function runBatchAction(
    action: LinkBatchAction,
    paths: string[] = selectedPaths,
    deleteConfirmed = false,
  ) {
    if (!target?.canWrite || paths.length === 0) return;

    const requestedPaths = [...paths];
    if (action === 'delete' && !deleteConfirmed) {
      setBatchFeedback(null);
      setPendingDeletePaths(requestedPaths);
      return;
    }

    setPendingDeletePaths([]);
    setBatchAction(action);
    setBatchFeedback(null);
    setSearchError('');
    setNotice('');

    const currentCursor = cursorStack[cursorStack.length - 1] ?? null;
    const reconcilePage = async () => {
      const refreshed = await requestPage(currentCursor, activePrefix);
      if (
        ['delete', 'restore'].includes(action) &&
        refreshed?.items.length === 0 &&
        cursorStack.length > 1
      ) {
        const previousCursor = cursorStack[cursorStack.length - 2] ?? null;
        const previousPage = await requestPage(previousCursor, activePrefix);
        if (previousPage) setCursorStack((current) => current.slice(0, -1));
      }
    };

    try {
      const response = await fetch('/api/links/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetId: target.id,
          action,
          paths: requestedPaths,
        }),
      });
      const payload: unknown = await response.json().catch(() => ({}));

      if (!response.ok) {
        setSearchError(translateApiError(payload, t, 'manager.batchFailed'));
        setBatchFeedback({
          kind: 'uncertain',
          action,
          requestedCount: requestedPaths.length,
        });
        await reconcilePage();
        return;
      }

      const result = parseLinkBatchResponse(payload);
      if (!result) {
        setSearchError(t('manager.invalidBatch'));
        setBatchFeedback({
          kind: 'uncertain',
          action,
          requestedCount: requestedPaths.length,
        });
        await reconcilePage();
        return;
      }

      const successfulPaths = new Set(result.succeeded.map((entry) => entry.path));
      const updatedItems = new Map(
        result.succeeded
          .filter((entry) => entry.item)
          .map((entry) => [entry.path, entry.item as LinkRecord]),
      );

      setSelectedRecord((current) => {
        if (!current || !successfulPaths.has(current.path)) return current;
        if (action === 'delete' || action === 'restore') return null;
        return updatedItems.get(current.path) ?? current;
      });
      setItems((current) =>
        current
          .filter(
            (record) =>
              !['delete', 'restore'].includes(action) || !successfulPaths.has(record.path),
          )
          .map((record) => updatedItems.get(record.path) ?? record),
      );
      setBatchFeedback({
        kind: 'result',
        action,
        succeededCount: result.succeeded.length,
        failed: result.failed,
      });

      await reconcilePage();
      // A just-written item can still appear in the eventually consistent GSI.
      setItems((current) =>
        current
          .filter(
            (record) =>
              !['delete', 'restore'].includes(action) || !successfulPaths.has(record.path),
          )
          .map((record) => updatedItems.get(record.path) ?? record),
      );
      setSelectedPaths(result.failed.map((entry) => entry.path));
    } catch {
      setSearchError(t('common.networkError'));
      setBatchFeedback({
        kind: 'uncertain',
        action,
        requestedCount: requestedPaths.length,
      });
      await reconcilePage();
    } finally {
      setBatchAction(null);
    }
  }

  async function deleteLink(record: LinkRecord) {
    setSelectedRecord(null);
    await runBatchAction('delete', [record.path]);
  }

  const pageNumber = cursorStack.length;
  const mutating = batchAction !== null || Boolean(updatingPath);
  const batchControlsDisabled = !target?.canWrite || batchAction !== null || listLoading;
  const emptyMessage = nextCursor ? t('manager.searchContinue') : t('manager.noMatches');

  return (
    <div className="manager-workspace">
      <LinkSearchForm
        view={view}
        searchInput={searchInput}
        onSearchInputChange={setSearchInput}
        searchOptions={searchOptions}
        onSearchOptionsChange={setSearchOptions}
        searchError={searchError}
        listLoading={listLoading}
        mutating={mutating}
        hasTarget={Boolean(target)}
        onSubmit={() => void applyPrefix()}
        onReset={() => void applyPrefix(true)}
      />

      {notice ? (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      ) : null}

      <div className="manager-browser">
        <section
          className="panel link-browser-panel"
          aria-labelledby="link-list-title"
          aria-busy={listLoading}
        >
          <header className="link-browser-header">
            <div>
              <h2 id="link-list-title">
                {activePrefix
                  ? t('manager.prefixTitle', { prefix: activePrefix })
                  : view === 'trash'
                    ? t('life.trash')
                    : t('manager.allLinks')}
              </h2>
              <p role="status">
                {t('manager.pageSummary', {
                  page: pageNumber,
                  count: items.length,
                })}
              </p>
            </div>
            <button
              className="icon-button"
              type="button"
              title={t('manager.refresh')}
              aria-label={t('manager.refresh')}
              disabled={listLoading || !target}
              onClick={() =>
                void requestPage(cursorStack[cursorStack.length - 1] ?? null, activePrefix)
              }
            >
              <RefreshIcon />
            </button>
          </header>

          {listError ? (
            <div className="list-alert">
              <div className="alert alert-error" role="alert">
                {listError}
              </div>
            </div>
          ) : null}

          {selectedPaths.length > 0 ? (
            <LinkBulkToolbar
              view={view}
              selectedCount={selectedPaths.length}
              batchAction={batchAction}
              disabled={batchControlsDisabled}
              onClear={() => {
                setSelectedPaths([]);
                setPendingDeletePaths([]);
              }}
              onAction={(action) => void runBatchAction(action)}
            />
          ) : null}

          {pendingDeletePaths.length > 0 ? (
            <LinkBatchDeleteConfirmation
              targetName={target?.name}
              paths={pendingDeletePaths}
              onConfirm={() => void runBatchAction('delete', pendingDeletePaths, true)}
              onCancel={() => setPendingDeletePaths([])}
            />
          ) : null}

          {batchFeedback ? (
            <LinkBatchFeedback
              feedback={batchFeedback}
              retryDisabled={batchControlsDisabled}
              onDismiss={() => setBatchFeedback(null)}
              onRetry={(action, paths) => void runBatchAction(action, paths, true)}
            />
          ) : null}

          <LinkList
            items={items}
            redirectBaseUrl={target?.redirectBaseUrl ?? ''}
            selectedPath={selectedRecord?.path}
            loading={listLoading}
            emptyMessage={emptyMessage}
            selectedPaths={selectedPaths}
            onSelect={showRecord}
            onCopy={(record) => void copyShortUrl(record)}
            selectionDisabled={!target?.canWrite}
            onToggleSelection={toggleSelection}
            onToggleAll={toggleAllVisible}
          />

          <LinkPagination
            page={pageNumber}
            hasPrevious={cursorStack.length > 1}
            hasNext={Boolean(nextCursor)}
            loading={listLoading}
            onPrevious={() => void handlePreviousPage()}
            onNext={() => void handleNextPage()}
          />
        </section>

        <DetailsDrawer open={Boolean(selectedRecord)} onClose={() => setSelectedRecord(null)}>
          {selectedRecord ? (
            <LinkDetailsPanel
              key={`${target?.id ?? 'none'}:${selectedRecord?.path ?? 'empty'}:${selectedRecord?.updatedAt ?? ''}`}
              target={target}
              record={selectedRecord}
              deleting={batchAction !== null}
              updating={updatingPath === selectedRecord?.path}
              copied={copiedPath === selectedRecord?.path}
              onCopy={(record) => void copyShortUrl(record)}
              onDelete={(record) => void deleteLink(record)}
              onUpdate={updateLink}
              updateError={searchError}
            />
          ) : null}
        </DetailsDrawer>
      </div>
    </div>
  );
}
