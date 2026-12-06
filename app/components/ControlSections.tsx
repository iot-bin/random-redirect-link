import { useState, type Dispatch, type SetStateAction } from 'react';
import { controlCopy } from '@/lib/control-copy';
import { DropdownSelect } from './DropdownSelect';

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
  hidden,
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
  hidden: boolean;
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
  return (
    <div hidden={hidden} className="control-section">
      <p>{c.inviteHelp}</p>
      <form
        className="control-invite"
        onSubmit={(e) => {
          e.preventDefault();
          void save('members', { email }, 'POST');
        }}
      >
        <label>
          {c.email}
          <input
            className="control-input"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <button className="button" disabled={busy}>
          {c.invite}
        </button>
      </form>
      {members.map((member, i) => (
        <details key={member.sub} className="control-disclosure">
          <summary>
            <span>{member.email || member.sub}</span>
            <span className="control-badge">
              {member.removing
                ? c.removing
                : member.sub === owner
                  ? c.owner
                  : member.role === 'admin'
                    ? c.admin
                    : c.member}
            </span>
          </summary>
          <fieldset
            disabled={busy || member.sub === owner || member.sub === currentSub}
            className="control-card"
          >
            <div className="control-field">
              <span>{c.role}</span>
              <DropdownSelect
                ariaLabel={c.role}
                disabled={busy || member.sub === owner || member.sub === currentSub}
                value={member.role}
                options={[
                  { value: 'member', label: c.member },
                  { value: 'admin', label: c.admin },
                ]}
                onChange={(value) =>
                  setMembers(members.map((m, n) => (n === i ? { ...m, role: value } : m)))
                }
              />
            </div>
            <label className="control-checkbox">
              <input
                type="checkbox"
                checked={member.active}
                onChange={(e) =>
                  setMembers(
                    members.map((m, n) => (n === i ? { ...m, active: e.target.checked } : m)),
                  )
                }
              />
              {c.active}
            </label>
            {member.role !== 'admin'
              ? config?.targets.map((t) => (
                  <div className="control-field" key={t.id}>
                    <span>{t.name}</span>
                    <DropdownSelect
                      ariaLabel={t.name}
                      disabled={busy || member.sub === owner || member.sub === currentSub}
                      value={member.grants[t.id] ?? ''}
                      options={[
                        { value: '', label: c.none },
                        { value: 'viewer', label: c.viewer },
                        { value: 'editor', label: c.editor },
                      ]}
                      onChange={(value) => {
                        const grants = { ...member.grants };
                        if (value) grants[t.id] = value;
                        else delete grants[t.id];
                        setMembers(members.map((m, n) => (n === i ? { ...m, grants } : m)));
                      }}
                    />
                  </div>
                ))
              : null}
            <div className="control-actions">
              <button
                className="button button-primary"
                type="button"
                onClick={() => void save('members', member)}
              >
                {c.save}
              </button>
              <button
                className="button button-danger"
                type="button"
                onClick={() => setPendingRemoval(member.sub)}
              >
                {c.removeMember}
              </button>
            </div>
            {pendingRemoval === member.sub ? (
              <div className="control-actions" role="alert">
                <p>{c.removeConfirm.replace('{name}', member.email || member.sub)}</p>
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
            ) : null}
          </fieldset>
        </details>
      ))}
    </div>
  );
}

export function ControlAuditSection({
  c,
  hidden,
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
  hidden: boolean;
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
    sub ? (members.find((m) => m.sub === sub)?.email ?? sub) : '';
  const targetName = (id?: string) => (id ? (targets.find((t) => t.id === id)?.name ?? id) : '');
  return (
    <div hidden={hidden} className="control-section">
      <div className="control-fields">
        <div className="control-field">
          <span>{c.auditActor}</span>
          <DropdownSelect
            ariaLabel={c.auditActor}
            disabled={loading}
            value={filters.actor}
            options={[
              { value: '', label: c.allActors },
              ...members.map((m) => ({ value: m.sub, label: m.email || m.sub })),
            ]}
            onChange={(actor) => onFilter({ ...filters, actor })}
          />
        </div>
        <div className="control-field">
          <span>{c.auditTarget}</span>
          <DropdownSelect
            ariaLabel={c.auditTarget}
            disabled={loading}
            value={filters.targetId}
            options={[
              { value: '', label: c.allTargets },
              ...targets.map((t) => ({ value: t.id, label: t.name })),
            ]}
            onChange={(targetId) => onFilter({ ...filters, targetId })}
          />
        </div>
      </div>
      <div className="control-audit" aria-busy={loading}>
        {entries.length === 0 && !loading ? <p>{c.auditEmpty}</p> : null}
        {entries.map((entry, i) => (
          <p key={entry.id + ':' + entry.phase + ':' + i}>
            <time>{new Date(entry.at).toLocaleString(locale)}</time> · {memberName(entry.actor)} ·{' '}
            {entry.operation}
            {entry.subject ? ' · ' + memberName(entry.subject) : ''}
            {entry.targetId ? ' · ' + targetName(entry.targetId) : ''} · {entry.phase}{' '}
            {entry.status}
          </p>
        ))}
      </div>
      {nextCursor ? (
        <div className="control-actions">
          <button
            className="button button-secondary"
            type="button"
            disabled={loading}
            onClick={onLoadMore}
          >
            {c.loadMore}
          </button>
        </div>
      ) : null}
    </div>
  );
}
