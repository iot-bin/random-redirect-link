'use client';
import { useLocale } from '@/lib/i18n/LocaleProvider';

export function ConsoleSkeleton() {
  const { t } = useLocale();
  return (
    <div className="app app-skeleton" role="status" aria-busy="true" aria-label={t('auth.loading')}>
      <aside className="sidebar" aria-hidden="true">
        <div className="sidebar-head">
          <span className="skeleton skeleton-brand" />
        </div>
        <div className="sidebar-env">
          <span className="skeleton skeleton-input" />
        </div>
        <div className="nav">
          {[0, 1, 2].map((index) => (
            <span key={index} className="skeleton skeleton-nav" />
          ))}
        </div>
      </aside>
      <main className="main" aria-hidden="true">
        <div className="page">
          <div className="page-header">
            <div className="page-heading">
              <span className="skeleton skeleton-title" />
              <span className="skeleton skeleton-text" />
            </div>
          </div>
          <div className="card">
            <div className="card-body form-stack">
              {[0, 1, 2].map((index) => (
                <div key={index} className="field">
                  <span className="skeleton skeleton-label" />
                  <span className="skeleton skeleton-input" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
