'use client';
import { useCallback, useEffect, useState } from 'react';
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

interface AuditPage {
  entries: ControlAuditEntry[];
  nextCursor: string | null;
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
  onChange,
  currentSub,
}: {
  onChange: () => void;
  currentSub: string;
}) {
  const { locale, t } = useLocale();
  const c = controlCopy[locale];
  const [section, setSection] = useState<'config' | 'members' | 'audit'>('config');
  const [config, setConfig] = useState<ControlConfig | null>(null);
  const [members, setMembers] = useState<ControlMember[]>([]);
  const [owner, setOwner] = useState('');
  const [audit, setAudit] = useState<AuditPage>({ entries: [], nextCursor: null });
  const [auditFilters, setAuditFilters] = useState(noAuditFilters);
  const [auditLoading, setAuditLoading] = useState(false);
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const apply = useCallback((data: ControlData) => {
    setConfig(data.config);
    setMembers(data.users.members);
    setOwner(data.users.ownerSub);
    setAudit(data.audit);
  }, []);

  const load = useCallback(
    () =>
      fetchControlData(auditFilters).then(apply, () => {
        setMessage(c.failed);
      }),
    [apply, auditFilters, c.failed],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchControlData(noAuditFilters, controller.signal).then(apply, () => {
      if (!controller.signal.aborted) setMessage(c.failed);
    });
    return () => controller.abort();
  }, [apply, c.failed]);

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
      setMessage(c.failed);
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
    setMessage('');
    try {
      const response = await fetch('/api/control/' + path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const payload: unknown = await response.json().catch(() => ({}));
        setMessage(translateApiError(payload, t, 'control.failed'));
        // Refresh versions so the admin can retry, e.g. an interrupted member removal.
        await load();
        return;
      }
      setMessage(success);
      if (method === 'POST') setEmail('');
      await load();
      onChange();
    } catch {
      setMessage(c.failed);
    } finally {
      setBusy(false);
    }
  }

  const removeMember = (member: ControlMember) =>
    save('members', { sub: member.sub, version: member.version }, 'DELETE', c.removed);

  return (
    <section className="panel control-panel">
      <div className="control-heading">
        <h2>{c.title}</h2>
        <button className="button" disabled={busy} onClick={() => void load()}>
          {c.reload}
        </button>
      </div>
      <div className="control-navigation" role="group" aria-label={c.title}>
        {(['config', 'members', 'audit'] as const).map((key) => (
          <button
            type="button"
            key={key}
            aria-pressed={section === key}
            onClick={() => setSection(key)}
          >
            {c[key]}
          </button>
        ))}
      </div>
      <p role="status">{message}</p>
      <ControlConfigSection
        c={c}
        config={config}
        setConfig={setConfig}
        setMessage={setMessage}
        busy={busy}
        hidden={section !== 'config'}
        save={save}
      />
      <ControlMembersSection
        c={c}
        hidden={section !== 'members'}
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
      <ControlAuditSection
        c={c}
        hidden={section !== 'audit'}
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
    </section>
  );
}
