'use client';

import Image from 'next/image';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { LanguageSwitcher } from '../components/LanguageSwitcher';
import { ThemeToggle } from '../components/ThemeProvider';
import { AlertIcon } from '../components/Icons';
import { getApiErrorKey } from '@/lib/i18n/errors';
import type { MessageKey } from '@/lib/i18n/messages';
import { useLocale } from '@/lib/i18n/LocaleProvider';

function getSafeReturnPath(): string {
  const requestedPath = new URLSearchParams(window.location.search).get('from');
  if (!requestedPath || !requestedPath.startsWith('/') || requestedPath.startsWith('//')) {
    return '/';
  }

  try {
    const returnUrl = new URL(requestedPath, window.location.origin);
    if (returnUrl.origin !== window.location.origin) return '/';
    return `${returnUrl.pathname}${returnUrl.search}${returnUrl.hash}`;
  } catch {
    return '/';
  }
}

export default function LoginPage() {
  const router = useRouter();
  const { t } = useLocale();
  const [username, setUsername] = useState('');
  const [challenge, setChallenge] = useState('');
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState<'none' | 'request' | 'confirm'>('none');
  const [notice, setNotice] = useState<MessageKey | null>(null);
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const error = errorKey ? t(errorKey) : '';

  async function onLogin(e: React.FormEvent) {
    e.preventDefault();
    setErrorKey(null);

    if (
      !username.trim() ||
      (recovery !== 'request' && challenge !== 'SOFTWARE_TOKEN_MFA' && !password)
    ) {
      setErrorKey('auth.required');
      return;
    }
    setLoading(true);
    try {
      const r = await fetch(recovery === 'none' ? '/api/auth/login' : '/api/auth/recovery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username,
          password,
          challenge: challenge || undefined,
          code,
          action: recovery === 'confirm' ? 'confirm' : 'request',
        }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        setErrorKey(getApiErrorKey(data, 'login.failed'));
        return;
      }
      if (recovery === 'request') {
        setRecovery('confirm');
        setPassword('');
        setNotice('auth.codeSent');
        return;
      }
      if (recovery === 'confirm') {
        setRecovery('none');
        setPassword('');
        setNotice('auth.passwordChanged');
        return;
      }
      if (data.challenge) {
        setChallenge(data.challenge);
        setPassword('');
        setCode('');
        return;
      }

      router.replace(getSafeReturnPath());
      router.refresh();
    } catch {
      setErrorKey('login.networkError');
    } finally {
      setLoading(false);
    }
  }

  const newPassword = challenge === 'NEW_PASSWORD_REQUIRED' || recovery === 'confirm';

  return (
    <div className="login">
      <aside className="login-art" aria-hidden="true">
        <div className="login-art-brand">
          <Image src="/logo.webp" alt="" width={28} height={28} priority />
          <span>{t('dashboard.brand')}</span>
        </div>
        <div className="login-art-route">
          <span className="login-art-chip mono">
            go.example.com/<b>launch</b>
          </span>
          <span className="login-art-line" />
          <span className="login-art-chip mono">k3f9a.example.com/launch</span>
          <span className="login-art-line" />
          <span className="login-art-chip mono">x7q2m.example.com/launch</span>
        </div>
        <p className="login-art-caption">{t('metadata.description')}</p>
      </aside>

      <div className="login-main">
        <div className="login-toolbar">
          <LanguageSwitcher compact />
          <ThemeToggle />
        </div>
        <div className="login-panel">
          <Image className="login-logo" src="/logo.webp" alt="" width={40} height={40} priority />
          <h1>{t('login.welcome')}</h1>
          <p className="muted">{t('login.description')}</p>

          <form onSubmit={onLogin} className="form-stack login-form">
            <div className="field">
              <label className="field-label" htmlFor="console-username">
                {t('auth.email')}
              </label>
              <input
                id="console-username"
                type="email"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={Boolean(challenge) || recovery === 'confirm'}
                autoComplete="username"
                required
                autoFocus
              />
            </div>
            {challenge === 'NEW_PASSWORD_REQUIRED' ? (
              <p className="alert alert-info" role="status">
                {t('auth.newPasswordHelp')}
              </p>
            ) : null}
            {recovery !== 'request' && !(challenge === 'SOFTWARE_TOKEN_MFA') ? (
              <div className="field">
                <label className="field-label" htmlFor="console-password">
                  {t(newPassword ? 'auth.newPassword' : 'login.password')}
                </label>
                <input
                  id="console-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t('login.passwordPlaceholder')}
                  autoComplete={newPassword ? 'new-password' : 'current-password'}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? 'login-error' : undefined}
                  required
                />
              </div>
            ) : null}
            {challenge === 'SOFTWARE_TOKEN_MFA' || recovery === 'confirm' ? (
              <div className="field">
                <label className="field-label" htmlFor="auth-code">
                  {t('auth.code')}
                </label>
                <input
                  id="auth-code"
                  className="mono otp-input"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  required
                />
              </div>
            ) : null}
            {notice ? (
              <p className="alert alert-success" role="status">
                {t(notice)}
              </p>
            ) : null}
            {error ? (
              <div id="login-error" role="alert" className="alert alert-error">
                <AlertIcon />
                <span>{error}</span>
              </div>
            ) : null}

            <button type="submit" className="button button-primary button-lg" disabled={loading}>
              {loading
                ? t('login.submitting')
                : t(
                    recovery === 'request'
                      ? 'auth.sendCode'
                      : recovery === 'confirm' || challenge
                        ? 'auth.continue'
                        : 'login.submit',
                  )}
            </button>
            <button
              type="button"
              className="link-button login-secondary"
              disabled={loading}
              onClick={() => {
                setRecovery(recovery === 'none' && !challenge ? 'request' : 'none');
                setChallenge('');
                setPassword('');
                setCode('');
                setErrorKey(null);
                setNotice(null);
              }}
            >
              {t(recovery === 'none' && !challenge ? 'auth.forgotPassword' : 'auth.back')}
            </button>
          </form>
        </div>
        <p className="login-footer">{t('login.footer')}</p>
      </div>
    </div>
  );
}
