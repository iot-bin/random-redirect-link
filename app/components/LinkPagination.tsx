'use client';

import { ChevronLeftIcon, ChevronRightIcon } from '@/app/components/Icons';
import { useLocale } from '@/lib/i18n/LocaleProvider';

export function LinkPagination({
  page,
  hasPrevious,
  hasNext,
  loading,
  onPrevious,
  onNext,
}: {
  page: number;
  hasPrevious: boolean;
  hasNext: boolean;
  loading: boolean;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const { t } = useLocale();
  return (
    <nav className="pagination-controls" aria-label={t('manager.pagination')}>
      <button
        className="button button-secondary"
        type="button"
        disabled={!hasPrevious || loading}
        onClick={onPrevious}
      >
        <ChevronLeftIcon />
        {t('manager.previous')}
      </button>
      <span>{t('manager.page', { page })}</span>
      <button
        className="button button-secondary"
        type="button"
        disabled={!hasNext || loading}
        onClick={onNext}
      >
        {t('manager.next')}
        <ChevronRightIcon />
      </button>
    </nav>
  );
}
