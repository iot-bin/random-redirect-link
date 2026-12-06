'use client';

import type { FormEvent, ReactNode } from 'react';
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
  /** Applies new filters immediately together with the current search text. */
  onOptionsApply: (options: SearchOptions) => void;
  searchError: string;
  listLoading: boolean;
  /** A batch action or single-link update is running. */
  mutating: boolean;
  hasTarget: boolean;
  onSubmit: () => void;
  onReset: () => void;
  /** Extra controls shown after the search button. */
  trailing?: ReactNode;
}

export function LinkSearchForm({
  view,
  searchInput,
  onSearchInputChange,
  searchOptions,
  onOptionsApply,
  searchError,
  listLoading,
  mutating,
  hasTarget,
  onSubmit,
  onReset,
  trailing,
}: LinkSearchFormProps) {
  const { t } = useLocale();
  const optionsDisabled = listLoading || mutating || !hasTarget;
  const filtered =
    searchInput.trim() !== '' ||
    (Object.keys(defaultSearchOptions) as Array<keyof SearchOptions>).some(
      (key) => searchOptions[key] !== defaultSearchOptions[key],
    );

  const stateOptions = [
    { value: 'all', label: t('manager.allStates') },
    ...(view === 'trash'
      ? [{ value: 'deleted', label: t('life.deleted') }]
      : [
          { value: 'active', label: t('life.active') },
          { value: 'scheduled', label: t('life.scheduled') },
          { value: 'expired', label: t('life.expired') },
          { value: 'disabled', label: t('life.disabled') },
        ]),
    { value: 'purged', label: t('life.purged') },
  ];

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <div className="list-toolbar">
      <h2 id="lookup-title" className="sr-only">
        {t('manager.title')}
      </h2>
      <form className="search-bar" onSubmit={handleSubmit} aria-labelledby="lookup-title">
        <div className={searchError ? 'search-field is-invalid' : 'search-field'}>
          <SearchIcon className="search-field-icon" />
          <label className="sr-only" htmlFor="lookup-path">
            {t('manager.searchLabel')}
          </label>
          <input
            id="lookup-path"
            type="search"
            value={searchInput}
            onChange={(event) => onSearchInputChange(event.target.value)}
            placeholder={t('manager.searchPlaceholder')}
            autoComplete="off"
            maxLength={512}
            disabled={mutating}
            title={t('manager.searchHelp')}
            aria-invalid={searchError ? true : undefined}
            aria-describedby={searchError ? 'lookup-help lookup-error' : 'lookup-help'}
          />
          <DropdownSelect
            className="search-mode"
            ariaLabel={t('manager.matchMode')}
            value={searchOptions.match}
            disabled={optionsDisabled}
            options={[
              { value: 'contains', label: t('manager.matchContains') },
              { value: 'prefix', label: t('manager.matchPrefix') },
              { value: 'exact', label: t('manager.matchExact') },
            ]}
            onChange={(match) => onOptionsApply({ ...searchOptions, match })}
          />
        </div>
        <button className="button button-primary" type="submit" disabled={optionsDisabled}>
          {listLoading ? t('manager.filtering') : t('manager.filter')}
        </button>
        {trailing}
        <p className="sr-only" id="lookup-help">
          {t('manager.searchHelp')}
        </p>
      </form>

      <div className="filter-row">
        <div className="chips" role="group" aria-label={t('manager.stateFilter')}>
          {stateOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={searchOptions.state === option.value}
              className={searchOptions.state === option.value ? 'chip is-active' : 'chip'}
              disabled={optionsDisabled}
              onClick={() => onOptionsApply({ ...searchOptions, state: option.value })}
            >
              {option.value !== 'all' ? (
                <span className={`chip-dot dot-${option.value}`} aria-hidden="true" />
              ) : null}
              {option.label}
            </button>
          ))}
        </div>
        <div className="filter-row-end">
          {filtered ? (
            <button
              className="link-button"
              type="button"
              disabled={optionsDisabled}
              onClick={onReset}
            >
              {t('manager.resetSearch')}
            </button>
          ) : null}
          <DropdownSelect
            className="sort-select"
            ariaLabel={t('manager.sortLabel')}
            value={searchOptions.sort}
            disabled={optionsDisabled}
            options={[
              { value: 'path-asc', label: t('manager.sortAsc') },
              { value: 'path-desc', label: t('manager.sortDesc') },
            ]}
            onChange={(sort) => onOptionsApply({ ...searchOptions, sort })}
          />
        </div>
      </div>

      {searchError ? (
        <div className="alert alert-error" id="lookup-error" role="alert">
          {searchError}
        </div>
      ) : null}
    </div>
  );
}
