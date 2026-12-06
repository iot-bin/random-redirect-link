'use client';

import { ChevronLeftIcon, ChevronRightIcon } from '@/app/components/Icons';
import { useLocale } from '@/lib/i18n/LocaleProvider';

export function LinkPagination({
  page,
  count,
  hasPrevious,
  hasNext,
  loading,
  onPrevious,
  onNext,
}: {
  page: number;
  count: number;
  hasPrevious: boolean;
  hasNext: boolean;
  loading: boolean;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const { t } = useLocale();
  return (
    <nav className="pagination" aria-label={t('manager.pagination')}>
      <span className="pagination-summary" role="status">
        {t('manager.pageSummary', { page, count })}
      </span>
      <div className="button-group">
        <button
          className="button button-secondary button-sm"
          type="button"
          disabled={!hasPrevious || loading}
          onClick={onPrevious}
        >
          <ChevronLeftIcon />
          {t('manager.previous')}
        </button>
        <button
          className="button button-secondary button-sm"
          type="button"
          disabled={!hasNext || loading}
          onClick={onNext}
        >
          {t('manager.next')}
          <ChevronRightIcon />
        </button>
      </div>
    </nav>
  );
}
