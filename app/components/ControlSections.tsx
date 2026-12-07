import { useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { controlCopy } from '@/lib/control-copy';
import { DropdownSelect } from './DropdownSelect';
import { ChevronDownIcon, TrashIcon } from './Icons';

export interface ControlTarget {
  id: string;
  name: string;
  redirectBaseUrl: string;
  apiId: string;
  stage: string;
  enabled: boolean;
}
export interface ControlConfig {
  version: number;
  targets: ControlTarget[];
  site: { title: string; description: string };
  defaultTargetId: string;
  allowedApiIds: string[];
}
export interface ControlMember {
  sub: string;
  email?: string;
  role: string;
  active: boolean;
  grants: Record<string, string>;
  version: number;
  removing?: boolean;
}
export interface ControlAuditEntry {
  id: string;
  at: string;
  actor: string;
  operation: string;
  targetId?: string;
  status?: number;
  phase: string;
  subject?: string;
}
export interface ControlAuditFilters {
  actor: string;
  targetId: string;
}

type Copy = (typeof controlCopy)[keyof typeof controlCopy];

export function ControlMembersSection({
  c,
  busy,
  email,
  setEmail,
  members,
  setMembers,
  owner,
  currentSub,
  config,
  save,
  remove,
}: {
  c: Copy;
  busy: boolean;
  email: string;
  setEmail: (value: string) => void;
  members: ControlMember[];
  setMembers: Dispatch<SetStateAction<ControlMember[]>>;
  owner: string;
  currentSub: string;
  config: ControlConfig | null;
  save: (path: string, body: unknown, method?: string) => Promise<void>;
  remove: (member: ControlMember) => Promise<void>;
}) {
  const [pendingRemoval, setPendingRemoval] = useState('');
  const targets = config?.targets ?? [];
  const grantLabel = (grant?: string) =>
    grant === 'editor' ? c.editor : grant === 'viewer' ? c.viewer : c.none;

  function updateMember(index: number, patch: Partial<ControlMember>) {
    setMembers(members.map((member, n) => (n === index ? { ...member, ...patch } : member)));
  }

  return (
    <div className="stack">
      <section className="card">
        <header className="card-header">
          <div>
            <h2 className="card-title">{c.invite}</h2>
            <p className="card-description">{c.inviteHelp}</p>
          </div>
        </header>
        <form
          className="card-body inline-form"
          onSubmit={(event) => {
            event.preventDefault();
            void save('members', { email }, 'POST');
          }}
        >
          <label className="field">
            <span className="sr-only">{c.email}</span>
            <input
              type="email"
              required
              placeholder="name@example.com"
              autoComplete="off"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <button className="button button-primary" disabled={busy}>
            {c.invite}
          </button>
        </form>
      </section>

      <section className="card">
        <header className="card-header">
          <h2 className="card-title">
            {c.members} <span className="count">{members.length}</span>
          </h2>
        </header>
        <div className="disclosure-list">
          {members.map((member, index) => {
            const locked = member.sub === owner || member.sub === currentSub;
            const name = member.email || member.sub;
            const access =
              member.role === 'admin'
                ? c.allAccess
                : targets
                    .filter((target) => member.grants[target.id])
                    .map((target) => `${target.name} · ${grantLabel(member.grants[target.id])}`)
                    .join(' / ') || c.none;
            return (
              <details key={member.sub} className="disclosure">
                <summary>
                  <span className="avatar" aria-hidden="true">
                    {name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="disclosure-title">
                    <strong>
                      {name}
                      {member.sub === currentSub ? <span className="tag">{c.you}</span> : null}
                    </strong>
                    <small>{access}</small>
                  </span>
                  {!member.active ? (
                    <span className="badge badge-disabled">{c.inactive}</span>
                  ) : null}
                  <span
                    className={
                      member.removing
                        ? 'badge badge-expired'
                        : member.sub === owner || member.role === 'admin'
                          ? 'badge badge-accent'
                          : 'badge badge-neutral'
                    }
                  >
                    {member.removing
                      ? c.removing
                      : member.sub === owner
                        ? c.owner
                        : member.role === 'admin'
                          ? c.admin
                          : c.member}
                  </span>
                  <ChevronDownIcon className="disclosure-chevron" />
                </summary>
                <fieldset disabled={busy || locked} className="disclosure-body">
                  {locked ? <p className="field-help">{c.ownerProtected}</p> : null}
                  <div className="form-grid">
                    <div className="field">
                      <span className="field-label">{c.role}</span>
                      <DropdownSelect
                        ariaLabel={c.role}
                        disabled={busy || locked}
                        value={member.role}
                        options={[
                          { value: 'member', label: c.member },
                          { value: 'admin', label: c.admin },
                        ]}
                        onChange={(value) => updateMember(index, { role: value })}
                      />
                    </div>
                    <div className="field">
                      <span className="field-label">{c.active}</span>
                      <label className="switch-field">
                        <input
                          type="checkbox"
                          role="switch"
                          className="switch"
                          checked={member.active}
                          onChange={(event) =>
                            updateMember(index, { active: event.target.checked })
                          }
                        />
                        <span>{member.active ? c.enabled : c.inactive}</span>
                      </label>
                    </div>
                  </div>
                  {member.role !== 'admin' && targets.length ? (
                    <div className="field">
                      <span className="field-label">{c.access}</span>
                      <div className="grant-list">
                        {targets.map((target) => (
                          <div className="grant-row" key={target.id}>
                            <span>{target.name}</span>
                            <DropdownSelect
                              ariaLabel={target.name}
                              disabled={busy || locked}
                              value={member.grants[target.id] ?? ''}
                              options={[
                                { value: '', label: c.none },
                                { value: 'viewer', label: c.viewer },
                                { value: 'editor', label: c.editor },
                              ]}
                              onChange={(value) => {
                                const grants = { ...member.grants };
                                if (value) grants[target.id] = value;
                                else delete grants[target.id];
                                updateMember(index, { grants });
                              }}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  {pendingRemoval === member.sub ? (
                    <div className="confirm-box" role="alert">
                      <p>{c.removeConfirm.replace('{name}', name)}</p>
                      <div className="button-row">
                        <button
                          className="button button-danger"
                          type="button"
                          onClick={() => {
                            setPendingRemoval('');
                            void remove(member);
                          }}
                        >
                          {c.confirmRemove}
                        </button>
                        <button
                          className="button button-secondary"
                          type="button"
                          onClick={() => setPendingRemoval('')}
                        >
                          {c.cancel}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="disclosure-actions">
                      <button
                        className="button button-danger-ghost"
                        type="button"
                        onClick={() => setPendingRemoval(member.sub)}
                      >
                        <TrashIcon />
                        {c.removeMember}
                      </button>
                      <button
                        className="button button-primary"
                        type="button"
                        onClick={() => void save('members', member)}
                      >
                        {c.save}
                      </button>
                    </div>
                  )}
                </fieldset>
              </details>
            );
          })}
        </div>
      </section>
    </div>
  );
}

export function ControlAuditSection({
  c,
  entries,
  locale,
  members,
  targets,
  filters,
  onFilter,
  nextCursor,
  loading,
  onLoadMore,
}: {
  c: Copy;
  entries: ControlAuditEntry[];
  locale: string;
  members: ControlMember[];
  targets: ControlTarget[];
  filters: ControlAuditFilters;
  onFilter: (filters: ControlAuditFilters) => void;
  nextCursor: string | null;
  loading: boolean;
  onLoadMore: () => void;
}) {
  const memberName = (sub?: string) =>
    sub ? (members.find((member) => member.sub === sub)?.email ?? sub) : '';
  const targetName = (id?: string) =>
    id ? (targets.find((target) => target.id === id)?.name ?? id) : '—';
  const formatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    [locale],
  );

  return (
    <section className="card">
      <header className="card-header filter-header">
        <DropdownSelect
          className="filter-select"
          ariaLabel={c.auditActor}
          disabled={loading}
          value={filters.actor}
          options={[
            { value: '', label: c.allActors },
            ...members.map((member) => ({ value: member.sub, label: member.email || member.sub })),
          ]}
          onChange={(actor) => onFilter({ ...filters, actor })}
        />
        <DropdownSelect
          className="filter-select"
          ariaLabel={c.auditTarget}
          disabled={loading}
          value={filters.targetId}
          options={[
            { value: '', label: c.allTargets },
            ...targets.map((target) => ({ value: target.id, label: target.name })),
          ]}
          onChange={(targetId) => onFilter({ ...filters, targetId })}
        />
      </header>
      <div className="table-wrap" aria-busy={loading}>
        {entries.length === 0 && !loading ? (
          <div className="empty-state">
            <p>{c.auditEmpty}</p>
          </div>
        ) : (
          <table className="table audit-table">
            <thead>
              <tr>
                <th scope="col">{c.auditTime}</th>
                <th scope="col">{c.auditActor}</th>
                <th scope="col">{c.auditOperation}</th>
                <th scope="col">{c.auditTarget}</th>
                <th scope="col">{c.auditResult}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, index) => {
                const ok =
                  entry.status === undefined || (entry.status >= 200 && entry.status < 400);
                return (
                  <tr key={entry.id + ':' + entry.phase + ':' + index}>
                    <td className="cell-muted nowrap">
                      <time dateTime={entry.at} title={entry.at}>
                        {formatter.format(new Date(entry.at))}
                      </time>
                    </td>
                    <td>{memberName(entry.actor)}</td>
                    <td>
                      <code className="code-chip">{entry.operation}</code>
                      {entry.subject ? (
                        <span className="cell-muted"> → {memberName(entry.subject)}</span>
                      ) : null}
                    </td>
                    <td>{targetName(entry.targetId)}</td>
                    <td className="nowrap">
                      <span className={ok ? 'badge badge-active' : 'badge badge-expired'}>
                        {entry.phase}
                        {entry.status ? ` · ${entry.status}` : ''}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {nextCursor ? (
        <footer className="card-footer">
          <button
            className="button button-secondary"
            type="button"
            disabled={loading}
            onClick={onLoadMore}
          >
            {c.loadMore}
          </button>
        </footer>
      ) : null}
    </section>
  );
}
