import { controlCopy } from '@/lib/control-copy';
import { DropdownSelect } from './DropdownSelect';
import { ChevronDownIcon, CreateIcon, TrashIcon } from './Icons';
import type { ControlConfig, ControlTarget } from './ControlSections';

type Copy = (typeof controlCopy)[keyof typeof controlCopy];
type TargetField = 'id' | 'name' | 'redirectBaseUrl' | 'apiId' | 'stage';

const TARGET_FIELDS: TargetField[] = ['name', 'id', 'redirectBaseUrl', 'apiId', 'stage'];

export function ControlConfigSection({
  c,
  config,
  setConfig,
  setMessage,
  busy,
  save,
}: {
  c: Copy;
  config: ControlConfig | null;
  setConfig: (config: ControlConfig) => void;
  setMessage: (message: string) => void;
  busy: boolean;
  save: (path: string, body: unknown, method?: string) => Promise<void>;
}) {
  if (!config) return null;
  const current = config;

  const fieldLabel: Record<TargetField, string> = {
    id: 'ID',
    name: c.name,
    redirectBaseUrl: c.domain,
    apiId: c.api,
    stage: c.stage,
  };

  function updateTarget(index: number, patch: Partial<ControlTarget>) {
    setConfig({
      ...current,
      targets: current.targets.map((target, n) => (n === index ? { ...target, ...patch } : target)),
    });
  }

  const apiOptions = current.allowedApiIds.map((id) => {
    const names = current.targets
      .filter((target) => target.apiId === id && target.name.trim())
      .map((target) => target.name);
    return {
      value: id,
      label: names.length ? `${[...new Set(names)].join(' / ')} · ${id}` : id,
    };
  });

  return (
    <form
      className="stack"
      onInvalidCapture={(event) => {
        const details = (event.target as HTMLElement).closest('details');
        if (details) details.open = true;
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (current.targets.some((target) => !current.allowedApiIds.includes(target.apiId))) {
          setMessage(c.selectApi);
          return;
        }
        void save('config', current);
      }}
    >
      <section className="card">
        <div className="card-body form-grid">
          <label className="field">
            <span className="field-label">{c.siteTitle}</span>
            <input
              maxLength={100}
              value={current.site.title}
              disabled={busy}
              onChange={(event) =>
                setConfig({ ...current, site: { ...current.site, title: event.target.value } })
              }
            />
          </label>
          <label className="field">
            <span className="field-label">{c.description}</span>
            <input
              maxLength={500}
              value={current.site.description}
              disabled={busy}
              onChange={(event) =>
                setConfig({
                  ...current,
                  site: { ...current.site, description: event.target.value },
                })
              }
            />
          </label>
        </div>
      </section>

      <section className="card">
        <header className="card-header">
          <div>
            <h2 className="card-title">{c.config}</h2>
            <p className="card-description">
              {current.allowedApiIds.length ? c.configHelp : c.noApis}
            </p>
          </div>
          <button
            type="button"
            className="button button-secondary"
            disabled={busy || current.targets.length >= 50}
            onClick={() =>
              setConfig({
                ...current,
                targets: [
                  ...current.targets,
                  {
                    id: '',
                    name: '',
                    redirectBaseUrl: '',
                    apiId: '',
                    stage: '$default',
                    enabled: true,
                  },
                ],
              })
            }
          >
            <CreateIcon />
            {c.add}
          </button>
        </header>

        <div className="disclosure-list">
          {current.targets.map((target, index) => (
            <details key={index} className="disclosure">
              <summary>
                <span className="avatar avatar-square" aria-hidden="true">
                  {(target.name || '?').slice(0, 1).toUpperCase()}
                </span>
                <span className="disclosure-title">
                  <strong>{target.name || c.add}</strong>
                  <small className="mono">
                    {target.redirectBaseUrl.replace(/^https?:\/\//, '') || '—'}
                  </small>
                </span>
                {current.defaultTargetId && current.defaultTargetId === target.id ? (
                  <span className="tag">{c.defaultTarget}</span>
                ) : null}
                <span className={target.enabled ? 'badge badge-active' : 'badge badge-disabled'}>
                  {target.enabled ? c.enabled : c.inactive}
                </span>
                <ChevronDownIcon className="disclosure-chevron" />
              </summary>
              <fieldset disabled={busy} className="disclosure-body">
                <div className="form-grid">
                  {TARGET_FIELDS.map((key) => (
                    <div className="field" key={key}>
                      <span className="field-label" id={`target-${index}-${key}`}>
                        {fieldLabel[key]}
                      </span>
                      {key === 'apiId' ? (
                        <DropdownSelect
                          ariaLabel={c.api}
                          placeholder={current.allowedApiIds.length ? c.selectApi : c.noApis}
                          disabled={busy || !current.allowedApiIds.length}
                          value={target.apiId}
                          options={apiOptions}
                          onChange={(value) => updateTarget(index, { apiId: value })}
                        />
                      ) : (
                        <input
                          aria-labelledby={`target-${index}-${key}`}
                          className={key === 'name' ? undefined : 'mono'}
                          required
                          value={target[key]}
                          onChange={(event) => updateTarget(index, { [key]: event.target.value })}
                        />
                      )}
                    </div>
                  ))}
                </div>
                <div className="disclosure-actions">
                  <label className="switch-field">
                    <input
                      type="checkbox"
                      role="switch"
                      className="switch"
                      checked={target.enabled}
                      onChange={(event) => updateTarget(index, { enabled: event.target.checked })}
                    />
                    <span>{c.enabled}</span>
                  </label>
                  <button
                    type="button"
                    className="button button-danger-ghost"
                    onClick={() =>
                      setConfig({
                        ...current,
                        targets: current.targets.filter((_, n) => n !== index),
                        defaultTargetId:
                          current.defaultTargetId === target.id ? '' : current.defaultTargetId,
                      })
                    }
                  >
                    <TrashIcon />
                    {c.remove}
                  </button>
                </div>
              </fieldset>
            </details>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="card-body settings-row">
          <div>
            <span className="field-label">{c.defaultTarget}</span>
          </div>
          <DropdownSelect
            ariaLabel={c.defaultTarget}
            placeholder={c.selectDefault}
            disabled={busy}
            value={current.defaultTargetId}
            options={current.targets
              .filter((target) => target.enabled)
              .map((target) => ({ value: target.id, label: target.name }))}
            onChange={(value) => setConfig({ ...current, defaultTargetId: value })}
          />
        </div>
      </section>

      <div className="save-bar">
        <button className="button button-primary" disabled={busy}>
          {c.save}
        </button>
      </div>
    </form>
  );
}
