'use client';
import { useEffect, useState } from 'react';
import { useLocale } from '@/lib/i18n/LocaleProvider';
import { controlCopy } from '@/lib/control-copy';
import { ShieldIcon } from './Icons';

export function MfaPanel() {
  const { locale } = useLocale();
  const c = controlCopy[locale];
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/auth/mfa', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!controller.signal.aborted) {
          setEnabled(data.enabled);
          setFailed(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => controller.abort();
  }, [revision]);

  async function submit(action: string) {
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch('/api/auth/mfa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, code }),
      });
      if (!response.ok) throw new Error();
      const data = await response.json();
      setSecret(data.secret ?? '');
      setCode('');
      if (data.enabled) {
        setEnabled(true);
        setRevision((value) => value + 1);
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card" aria-labelledby="mfa-title">
      <header className="card-header">
        <div className="card-header-icon">
          <span className="icon-tile" aria-hidden="true">
            <ShieldIcon />
          </span>
          <div>
            <h2 className="card-title" id="mfa-title">
              {c.mfa}
            </h2>
            <p className="card-description">{enabled ? c.mfaEnabledHelp : c.mfaDescription}</p>
          </div>
        </div>
        {enabled !== null ? (
          <span className={enabled ? 'badge badge-active' : 'badge badge-disabled'}>
            {enabled ? c.mfaEnabled : c.mfaDisabled}
          </span>
        ) : null}
      </header>

      {failed || enabled === null || enabled === false ? (
        <div className="card-body">
          {failed ? (
            <div className="alert alert-error alert-inline" role="alert">
              <span>{c.failed}</span>
              <button
                className="button button-secondary button-sm"
                onClick={() => setRevision((v) => v + 1)}
              >
                {c.reload}
              </button>
            </div>
          ) : enabled === null ? (
            <p className="muted" role="status">
              {c.loading}
            </p>
          ) : secret ? (
            <form
              className="mfa-enrollment"
              onSubmit={(event) => {
                event.preventDefault();
                void submit('verify');
              }}
            >
              <p className="muted">{c.mfaHelp}</p>
              <code className="secret">{secret}</code>
              <div className="inline-form">
                <label className="field">
                  <span className="sr-only">{c.code}</span>
                  <input
                    className="mono otp-input"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="000000"
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    required
                    pattern="[0-9]{6}"
                    maxLength={6}
                  />
                </label>
                <button className="button button-primary" disabled={busy}>
                  {c.verify}
                </button>
              </div>
            </form>
          ) : (
            <button
              className="button button-secondary"
              disabled={busy}
              onClick={() => void submit('setup')}
            >
              {c.setup}
            </button>
          )}
        </div>
      ) : null}
    </section>
  );
}
