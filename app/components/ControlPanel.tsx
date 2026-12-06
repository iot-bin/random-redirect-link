'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocale } from '@/lib/i18n/LocaleProvider';
import { controlCopy } from '@/lib/control-copy';
import { translateApiError } from '@/lib/i18n/errors';
import { ControlConfigSection } from './ControlConfigSection';
import { ControlAuditSection, ControlMembersSection } from './ControlSections';
import type {
  ControlAuditEntry,
  ControlAuditFilters,
  ControlConfig,
  ControlMember,
} from './ControlSections';

export type ControlSection = 'config' | 'members' | 'audit';

interface AuditPage {
  entries: ControlAuditEntry[];
  nextCursor: string | null;
}

interface Notice {
  text: string;
  tone: 'success' | 'error';
}

const noAuditFilters: ControlAuditFilters = { actor: '', targetId: '' };

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { cache: 'no-store', signal });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

function fetchAuditPage(filters: ControlAuditFilters, cursor?: string, signal?: AbortSignal) {
  const query = new URLSearchParams();
  if (filters.actor) query.set('actor', filters.actor);
  if (filters.targetId) query.set('targetId', filters.targetId);
  if (cursor) query.set('cursor', cursor);
  const suffix = query.size ? '?' + query.toString() : '';
  return fetchJson<AuditPage>('/api/control/audit' + suffix, signal);
}

async function fetchControlData(filters: ControlAuditFilters, signal?: AbortSignal) {
  const [config, users, audit] = await Promise.all([
    fetchJson<ControlConfig>('/api/control/config', signal),
    fetchJson<{ members: ControlMember[]; ownerSub: string }>('/api/control/members', signal),
    fetchAuditPage(filters, undefined, signal),
  ]);
  return { config, users, audit };
}

type ControlData = Awaited<ReturnType<typeof fetchControlData>>;

export function ControlPanel({
  section,
  reloadToken,
  onChange,
  currentSub,
}: {
  section: ControlSection;
  /** Changing this value reloads configuration, members and audit events. */
  reloadToken: number;
  onChange: () => void;
  currentSub: string;
}) {
  const { locale, t } = useLocale();
  const c = controlCopy[locale];
  const [config, setConfig] = useState<ControlConfig | null>(null);
  const [members, setMembers] = useState<ControlMember[]>([]);
  const [owner, setOwner] = useState('');
  const [audit, setAudit] = useState<AuditPage>({ entries: [], nextCursor: null });
  const [auditFilters, setAuditFilters] = useState(noAuditFilters);
  const [auditLoading, setAuditLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [email, setEmail] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);

  const fail = useCallback((text: string) => setNotice({ text, tone: 'error' }), []);

  const apply = useCallback((data: ControlData) => {
    setConfig(data.config);
    setMembers(data.users.members);
    setOwner(data.users.ownerSub);
    setAudit(data.audit);
    setLoaded(true);
  }, []);

  const load = useCallback(
    () => fetchControlData(auditFilters).then(apply, () => fail(c.failed)),
    [apply, auditFilters, c.failed, fail],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchControlData(noAuditFilters, controller.signal).then(apply, () => {
      if (!controller.signal.aborted) fail(c.failed);
    });
    return () => controller.abort();
  }, [apply, c.failed, fail]);

  const firstReload = useRef(reloadToken);
  useEffect(() => {
    if (reloadToken === firstReload.current) return;
    setNotice(null);
    void load();
    // Only an explicit refresh request should reload; `load` changes with filters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadToken]);

  async function loadAudit(filters: ControlAuditFilters, cursor?: string) {
    setAuditLoading(true);
    try {
      const page = await fetchAuditPage(filters, cursor);
      setAudit((current) =>
        cursor
          ? { entries: [...current.entries, ...page.entries], nextCursor: page.nextCursor }
          : page,
      );
    } catch {
      fail(c.failed);
    } finally {
      setAuditLoading(false);
    }
  }

  function filterAudit(filters: ControlAuditFilters) {
    setAuditFilters(filters);
    void loadAudit(filters);
  }

  async function save(path: string, body: unknown, method = 'PUT', success = c.saved) {
    setBusy(true);
    setNotice(null);
    try {
      const response = await fetch('/api/control/' + path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => ({}));
        fail(translateApiError(payload, t, 'control.failed'));
        // Refresh versions so the admin can retry, e.g. an interrupted member removal.
        await load();
        return;
      }
      setNotice({ text: success, tone: 'success' });
      if (method === 'POST') setEmail('');
      await load();
      onChange();
    } catch {
      fail(c.failed);
    } finally {
      setBusy(false);
    }
  }

  const removeMember = (member: ControlMember) =>
    save('members', { sub: member.sub, version: member.version }, 'DELETE', c.removed);

  return (
    <div className="stack">
      {notice ? (
        <div
          className={notice.tone === 'success' ? 'alert alert-success' : 'alert alert-error'}
          role={notice.tone === 'success' ? 'status' : 'alert'}
        >
          {notice.text}
        </div>
      ) : null}

      {!loaded && !notice ? (
        <div className="card">
          <div className="empty-state" role="status">
            <span className="spinner" aria-hidden="true" />
            <p>{c.loading}</p>
          </div>
        </div>
      ) : null}

      {section === 'config' ? (
        <ControlConfigSection
          c={c}
          config={config}
          setConfig={setConfig}
          setMessage={fail}
          busy={busy}
          save={save}
        />
      ) : section === 'members' ? (
        loaded ? (
          <ControlMembersSection
            c={c}
            busy={busy}
            email={email}
            setEmail={setEmail}
            members={members}
            setMembers={setMembers}
            owner={owner}
            currentSub={currentSub}
            config={config}
            save={save}
            remove={removeMember}
          />
        ) : null
      ) : loaded ? (
        <ControlAuditSection
          c={c}
          entries={audit.entries}
          locale={locale}
          members={members}
          targets={config?.targets ?? []}
          filters={auditFilters}
          onFilter={filterAudit}
          nextCursor={audit.nextCursor}
          loading={auditLoading}
          onLoadMore={() => void loadAudit(auditFilters, audit.nextCursor ?? undefined)}
        />
      ) : null}
    </div>
  );
}
