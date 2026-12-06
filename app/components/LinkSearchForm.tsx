'use client';

import type { Dispatch, FormEvent, SetStateAction } from 'react';
import { SearchIcon } from '@/app/components/Icons';
import { DropdownSelect } from '@/app/components/DropdownSelect';
import { useLocale } from '@/lib/i18n/LocaleProvider';

export const defaultSearchOptions = { match: 'contains', state: 'all', sort: 'path-asc' };
export type SearchOptions = typeof defaultSearchOptions;

interface LinkSearchFormProps {
  view: 'links' | 'trash';
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  searchOptions: SearchOptions;
  onSearchOptionsChange: Dispatch<SetStateAction<SearchOptions>>;
  searchError: string;
  listLoading: boolean;
  /** A batch action or single-link update is running. */
  mutating: boolean;
  hasTarget: boolean;
  onSubmit: () => void;
  onReset: () => void;
}

export function LinkSearchForm({
  view,
  searchInput,
  onSearchInputChange,
  searchOptions,
  onSearchOptionsChange,
  searchError,
  listLoading,
  mutating,
  hasTarget,
  onSubmit,
  onReset,
}: LinkSearchFormProps) {
  const { t } = useLocale();
  const optionsDisabled = listLoading || mutating;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <section className="panel lookup-panel" aria-labelledby="lookup-title">
      <h2 id="lookup-title" className="sr-only">
        {t('manager.title')}
      </h2>

      <form className="lookup-form" onSubmit={handleSubmit}>
        <div className="form-field">
          <label className="sr-only" htmlFor="lookup-path">
            {t('manager.searchLabel')}
          </label>
          <div className="manager-search-row">
            <input
              id="lookup-path"
              value={searchInput}
              onChange={(event) => onSearchInputChange(event.target.value)}
              placeholder={t('manager.searchPlaceholder')}
              autoComplete="off"
              maxLength={512}
              disabled={mutating}
              aria-invalid={searchError ? true : undefined}
              aria-describedby={searchError ? 'lookup-help lookup-error' : 'lookup-help'}
            />
            <button
              className="button button-primary"
              type="submit"
              disabled={optionsDisabled || !hasTarget}
            >
              <SearchIcon />
              {listLoading ? t('manager.filtering') : t('manager.filter')}
            </button>
          </div>
          <div className="manager-search-options">
            <div className="form-field">
              <span>{t('manager.matchMode')}</span>
              <DropdownSelect
                ariaLabel={t('manager.matchMode')}
                value={searchOptions.match}
                disabled={optionsDisabled}
                options={[
                  { value: 'contains', label: t('manager.matchContains') },
                  { value: 'prefix', label: t('manager.matchPrefix') },
                  { value: 'exact', label: t('manager.matchExact') },
                ]}
                onChange={(match) => onSearchOptionsChange((current) => ({ ...current, match }))}
              />
            </div>
            <div className="form-field">
              <span>{t('manager.stateFilter')}</span>
              <DropdownSelect
                ariaLabel={t('manager.stateFilter')}
                value={searchOptions.state}
                disabled={optionsDisabled}
                options={[
                  { value: 'all', label: t('manager.allStates') },
                  ...(view === 'trash'
                    ? [{ value: 'deleted', label: t('life.deleted') }]
                    : [
                        { value: 'active', label: t('life.active') },
                        { value: 'disabled', label: t('life.disabled') },
                        { value: 'scheduled', label: t('life.scheduled') },
                        { value: 'expired', label: t('life.expired') },
                      ]),
                  { value: 'purged', label: t('life.purged') },
                ]}
                onChange={(state) => onSearchOptionsChange((current) => ({ ...current, state }))}
              />
            </div>
            <div className="form-field">
              <span>{t('manager.sortLabel')}</span>
              <DropdownSelect
                ariaLabel={t('manager.sortLabel')}
                value={searchOptions.sort}
                disabled={optionsDisabled}
                options={[
                  { value: 'path-asc', label: t('manager.sortAsc') },
                  { value: 'path-desc', label: t('manager.sortDesc') },
                ]}
                onChange={(sort) => onSearchOptionsChange((current) => ({ ...current, sort }))}
              />
            </div>
            <button
              className="button button-secondary"
              type="button"
              disabled={optionsDisabled || !hasTarget}
              onClick={onReset}
            >
              {t('manager.resetSearch')}
            </button>
          </div>
          <p className="field-help" id="lookup-help">
            {t('manager.searchHelp')}
          </p>
        </div>
      </form>

      {searchError ? (
        <div className="alert alert-error" id="lookup-error" role="alert">
          {searchError}
        </div>
      ) : null}
    </section>
  );
}
