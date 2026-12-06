'use client';

import Image from 'next/image';
import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { useRouter } from 'next/navigation';
import { CreateLinkPanel } from '@/app/components/CreateLinkPanel';
import {
  ActivityIcon,
  CreateIcon,
  ExternalLinkIcon,
  GlobeIcon,
  ListIcon,
  LogoutIcon,
  MenuIcon,
  RefreshIcon,
  SettingsIcon,
  SidebarIcon,
  TrashIcon,
  UsersIcon,
} from '@/app/components/Icons';
import { LinkManagerPanel } from '@/app/components/LinkManagerPanel';
import { SettingsPanel } from '@/app/components/SettingsPanel';
import { ThemeToggle } from '@/app/components/ThemeProvider';
import { ControlPanel, type ControlSection } from './ControlPanel';
import { MfaPanel } from './MfaPanel';
import { DropdownSelect } from './DropdownSelect';
import { normalizePageSize } from '@/lib/console-preferences';
import type { ConsoleContext } from './ConsoleLoader';
import { controlCopy } from '@/lib/control-copy';
import { useLocale } from '@/lib/i18n/LocaleProvider';

type ConsoleSection = 'create' | 'manage' | 'trash' | 'settings' | ControlSection;

interface ConsoleDashboardProps extends ConsoleContext {
  onConfigurationChange: () => void;
}

interface NavEntry {
  id: ConsoleSection;
  label: string;
  Icon: ComponentType<{ className?: string }>;
}

const hostOf = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/+$/, '');

export function ConsoleDashboard({
  targets,
  defaultTargetId,
  preferences: savedPreferences,
  site,
  user,
  onConfigurationChange,
}: ConsoleDashboardProps) {
  const router = useRouter();
  const { t, locale } = useLocale();
  const c = controlCopy[locale];
  const isAdmin = user.role === 'admin';
  const initialTargetId = targets.some((target) => target.id === defaultTargetId)
    ? (defaultTargetId ?? '')
    : (targets[0]?.id ?? '');

  const [section, setSection] = useState<ConsoleSection>(
    targets.find((target) => target.id === initialTargetId)?.canWrite ? 'create' : 'manage',
  );
  const [managerInitialPath, setManagerInitialPath] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const [preferences, setPreferences] = useState({
    targetId: initialTargetId,
    pageSize: normalizePageSize(savedPreferences.pageSize),
  });
  const [preferenceError, setPreferenceError] = useState('');
  const [controlReload, setControlReload] = useState(0);
  const preferenceQueue = useRef<Promise<void>>(Promise.resolve());

  function updatePreferences(next: typeof preferences) {
    setPreferences(next);
    setPreferenceError('');
    preferenceQueue.current = preferenceQueue.current
      .catch(() => {})
      .then(async () => {
        const response = await fetch('/api/control/preferences', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(next),
        });
        if (!response.ok) throw new Error('Preference save failed');
      })
      .catch(() => setPreferenceError(t('api.unavailable')));
  }

  const { pageSize } = preferences;
  const selectedTargetId = targets.some((target) => target.id === preferences.targetId)
    ? preferences.targetId
    : initialTargetId;
  const selectedTarget = useMemo(
    () => targets.find((target) => target.id === selectedTargetId) ?? null,
    [selectedTargetId, targets],
  );

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMobileMenuOpen(false);
    }
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleEscape);
    };
  }, [mobileMenuOpen]);

  function navigate(nextSection: ConsoleSection) {
    if (nextSection === 'manage' && section !== 'manage') setManagerInitialPath('');
    setSection(nextSection);
    setMobileMenuOpen(false);
  }

  function manageCreatedLink(path: string) {
    setManagerInitialPath(path);
    setSection('manage');
    setMobileMenuOpen(false);
  }

  function changeTarget(targetId: string) {
    if (section === 'create' && !targets.find((target) => target.id === targetId)?.canWrite) {
      setSection('manage');
    }
    updatePreferences({ ...preferences, targetId });
    setManagerInitialPath('');
  }

  async function logout() {
    if (logoutPending) return;
    setLogoutPending(true);
    setLogoutError('');
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) {
        setLogoutError(t('dashboard.logoutFailed'));
        return;
      }
      router.replace('/login');
      router.refresh();
    } catch {
      setLogoutError(t('dashboard.logoutFailed'));
    } finally {
      setLogoutPending(false);
    }
  }

  const linkNav: NavEntry[] = [
    ...(selectedTarget?.canWrite
      ? [{ id: 'create' as const, label: t('dashboard.create'), Icon: CreateIcon }]
      : []),
    { id: 'manage', label: t('dashboard.manage'), Icon: ListIcon },
    { id: 'trash', label: t('life.trash'), Icon: TrashIcon },
  ];
  const adminNav: NavEntry[] = isAdmin
    ? [
        { id: 'config', label: c.config, Icon: GlobeIcon },
        { id: 'members', label: c.members, Icon: UsersIcon },
        { id: 'audit', label: c.audit, Icon: ActivityIcon },
      ]
    : [];

  const header = {
    create: { title: t('dashboard.create'), description: t('dashboard.createDescription') },
    manage: { title: t('dashboard.manage'), description: t('dashboard.manageDescription') },
    trash: { title: t('life.trash'), description: t('life.trashHelp') },
    settings: { title: t('dashboard.settings'), description: t('dashboard.settingsDescription') },
    config: { title: c.config, description: c.configDescription },
    members: { title: c.members, description: c.membersDescription },
    audit: { title: c.audit, description: c.auditDescription },
  }[section];
  const isLinkSection = section === 'create' || section === 'manage' || section === 'trash';
  const isControlSection = section === 'config' || section === 'members' || section === 'audit';

  function renderNavItem({ id, label, Icon }: NavEntry) {
    const active = section === id;
    return (
      <button
        key={id}
        className={active ? 'nav-item is-active' : 'nav-item'}
        type="button"
        title={sidebarCollapsed ? label : undefined}
        aria-current={active ? 'page' : undefined}
        onClick={() => navigate(id)}
      >
        <Icon />
        <span className="nav-item-label">{label}</span>
      </button>
    );
  }

  return (
    <div className={sidebarCollapsed ? 'app is-collapsed' : 'app'}>
      <button
        className={mobileMenuOpen ? 'sidebar-backdrop is-open' : 'sidebar-backdrop'}
        type="button"
        tabIndex={mobileMenuOpen ? 0 : -1}
        aria-label={t('dashboard.closeMenu')}
        onClick={() => setMobileMenuOpen(false)}
      />

      <aside className={mobileMenuOpen ? 'sidebar is-open' : 'sidebar'}>
        <div className="sidebar-head">
          <div className="brand">
            <Image src="/logo.webp" alt="" width={28} height={28} priority />
            <strong>{site.title || t('dashboard.brand')}</strong>
          </div>
          <button
            className="icon-button sidebar-collapse"
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            aria-label={t(
              sidebarCollapsed ? 'dashboard.expandSidebar' : 'dashboard.collapseSidebar',
            )}
            title={t(sidebarCollapsed ? 'dashboard.expandSidebar' : 'dashboard.collapseSidebar')}
            aria-expanded={!sidebarCollapsed}
          >
            <SidebarIcon />
          </button>
        </div>

        <div className="sidebar-env">
          <span className="nav-label">{t('dashboard.environment')}</span>
          <DropdownSelect
            className="env-select"
            ariaLabel={t('dashboard.environment')}
            value={selectedTargetId}
            disabled={!targets.length}
            placeholder={t('dashboard.environmentMissing')}
            options={targets.map((target) => ({
              value: target.id,
              label: target.name,
              description: hostOf(target.redirectBaseUrl),
            }))}
            onChange={changeTarget}
          />
        </div>

        <nav className="nav" aria-label={t('dashboard.mainNavigation')}>
          <div className="nav-group">
            <span className="nav-label">{t('dashboard.navLinks')}</span>
            {linkNav.map(renderNavItem)}
          </div>
          {adminNav.length ? (
            <div className="nav-group">
              <span className="nav-label">{c.title}</span>
              {adminNav.map(renderNavItem)}
            </div>
          ) : null}
        </nav>

        <div className="sidebar-foot">
          {renderNavItem({ id: 'settings', label: t('dashboard.settings'), Icon: SettingsIcon })}
          <div className="sidebar-foot-row">
            <button
              className="nav-item"
              type="button"
              onClick={logout}
              disabled={logoutPending}
              aria-busy={logoutPending}
              title={sidebarCollapsed ? t('dashboard.logout') : undefined}
            >
              <LogoutIcon />
              <span className="nav-item-label">
                {logoutPending ? t('dashboard.loggingOut') : t('dashboard.logout')}
              </span>
            </button>
            <ThemeToggle className="icon-button sidebar-theme" />
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="mobile-bar">
          <button
            className="icon-button"
            type="button"
            aria-label={t('dashboard.openMenu')}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(true)}
          >
            <MenuIcon />
          </button>
          <strong>{header.title}</strong>
          <ThemeToggle />
        </header>

        <div className="page">
          <header className="page-header">
            <div className="page-heading">
              <h1>{header.title}</h1>
              <p>{header.description}</p>
            </div>
            {isLinkSection && selectedTarget ? (
              <div className="page-actions">
                <a
                  className="domain-chip"
                  href={selectedTarget.redirectBaseUrl}
                  target="_blank"
                  rel="noreferrer"
                  title={selectedTarget.redirectBaseUrl}
                >
                  <span className="domain-chip-dot" aria-hidden="true" />
                  <span>{selectedTarget.name}</span>
                  <span className="domain-chip-host">{hostOf(selectedTarget.redirectBaseUrl)}</span>
                  <ExternalLinkIcon />
                </a>
                {section === 'manage' && selectedTarget.canWrite ? (
                  <button
                    className="button button-primary"
                    type="button"
                    onClick={() => navigate('create')}
                  >
                    <CreateIcon />
                    {t('dashboard.create')}
                  </button>
                ) : null}
              </div>
            ) : isControlSection ? (
              <div className="page-actions">
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={() => setControlReload((v) => v + 1)}
                >
                  <RefreshIcon />
                  {c.reload}
                </button>
              </div>
            ) : null}
          </header>

          {preferenceError || logoutError ? (
            <div className="alert alert-error" role="alert">
              {preferenceError || logoutError}
            </div>
          ) : null}
          {targets.length === 0 ? (
            <div className="alert alert-error" role="alert">
              {t('dashboard.configurationError')}
            </div>
          ) : null}
          {isLinkSection && selectedTarget && !selectedTarget.canWrite ? (
            <div className="alert alert-info" role="status">
              {c.readonly}
            </div>
          ) : null}

          <div key={isControlSection ? 'control' : section} className="page-body">
            {section === 'create' && selectedTarget?.canWrite ? (
              <CreateLinkPanel
                key={selectedTargetId}
                target={selectedTarget}
                onManage={manageCreatedLink}
              />
            ) : section === 'manage' || section === 'trash' ? (
              <LinkManagerPanel
                key={`${selectedTargetId}:${section}:${managerInitialPath}:${pageSize}`}
                view={section === 'trash' ? 'trash' : 'links'}
                target={selectedTarget}
                initialPath={section === 'trash' ? '' : managerInitialPath}
                pageSize={pageSize}
              />
            ) : (section === 'config' || section === 'members' || section === 'audit') &&
              isAdmin ? (
              <ControlPanel
                section={section}
                reloadToken={controlReload}
                onChange={onConfigurationChange}
                currentSub={user.sub}
              />
            ) : (
              <div className="stack">
                <SettingsPanel
                  targets={targets}
                  selectedTargetId={selectedTargetId}
                  pageSize={pageSize}
                  onTargetChange={changeTarget}
                  onPageSizeChange={(next) => updatePreferences({ ...preferences, pageSize: next })}
                />
                <MfaPanel />
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
