'use client';

import { useMemo, useRef, useState } from 'react';
import { ScheduleFields, LifecycleBadge, LifecycleDates } from './LinkLifecycle';
import { scheduleInput } from '@/lib/link-lifecycle';
import {
  CheckIcon,
  CopyIcon,
  CornerDownRightIcon,
  CreateIcon,
  ExternalLinkIcon,
  LinkIcon,
  PinIcon,
  SearchIcon,
  ShuffleIcon,
} from '@/app/components/Icons';
import { QrCode } from './QrCode';
import { buildShortUrl, getLinkPathError, getLinkTarget, normalizeLinkPath } from '@/lib/link-path';
import type { LinkRecord, PublicApiTarget } from '@/lib/link-types';
import { getSubdomainLengthError, getTargetUrlError } from '@/lib/link-validation';
import { translateApiError, translateValidationError } from '@/lib/i18n/errors';
import { useLocale } from '@/lib/i18n/LocaleProvider';

interface CreateLinkPanelProps {
  target: PublicApiTarget | null;
  onManage: (path: string) => void;
}

/** Allows line breaks after each slash so long URLs wrap at path boundaries. */
function breakAtSlashes(value: string) {
  return value
    .split('/')
    .flatMap((part, index, parts) =>
      index < parts.length - 1 ? [part, '/', <wbr key={index} />] : [part],
    );
}

/** Illustrates where a visitor lands, e.g. https://•••••.example.com/path. */
function previewTarget(targetUrl: string, random: boolean, length: number) {
  if (!random) return targetUrl;
  try {
    const url = new URL(targetUrl);
    const mask = '•'.repeat(Math.min(Math.max(length || 0, 3), 32));
    return `${url.protocol}//${mask}.${url.host}${url.pathname === '/' ? '' : url.pathname}`;
  } catch {
    return targetUrl;
  }
}

export function CreateLinkPanel({ target, onManage }: CreateLinkPanelProps) {
  const { t } = useLocale();
  const [path, setPath] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [targetUrl, setTargetUrl] = useState('');
  const [randomSubdomain, setRandomSubdomain] = useState(true);
  const [subdomainLength, setSubdomainLength] = useState(5);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<LinkRecord | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const pathInputRef = useRef<HTMLInputElement>(null);

  const normalizedPath = useMemo(() => normalizeLinkPath(path), [path]);
  const pathError = useMemo(() => translateValidationError(getLinkPathError(path), t), [path, t]);
  const trimmedTarget = targetUrl.trim();
  const targetUrlError = useMemo(
    () => translateValidationError(getTargetUrlError(trimmedTarget), t),
    [t, trimmedTarget],
  );
  const lengthError = randomSubdomain
    ? translateValidationError(getSubdomainLengthError(subdomainLength), t)
    : '';

  const baseUrl = target ? target.redirectBaseUrl.replace(/\/+$/, '') + '/' : '';
  const host = baseUrl.replace(/^https?:\/\//, '');
  const resultShortUrl = target && result ? buildShortUrl(target.redirectBaseUrl, result.path) : '';

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setCopied(false);

    const validationError =
      (!target ? t('common.chooseEnvironment') : '') || targetUrlError || pathError || lengthError;
    if (validationError) {
      setError(validationError);
      return;
    }

    let schedule;
    try {
      schedule = scheduleInput(startsAt, expiresAt);
    } catch {
      setError(t('life.invalid'));
      return;
    }
    setSubmitting(true);
    try {
      const response = await fetch('/api/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targetId: target?.id,
          path: normalizedPath,
          ...schedule,
          targetUrl: trimmedTarget,
          randomSubdomain,
          ...(randomSubdomain ? { subdomainLength } : {}),
        }),
      });
      const payload: unknown = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(translateApiError(payload, t, 'create.failed'));
        return;
      }
      setResult(payload as LinkRecord);
    } catch {
      setError(t('common.networkError'));
    } finally {
      setSubmitting(false);
    }
  }

  async function copyShortUrl() {
    if (!resultShortUrl) return;
    try {
      await navigator.clipboard.writeText(resultShortUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1_500);
    } catch {
      setError(t('create.copyFailed'));
    }
  }

  function createAnother() {
    setResult(null);
    setPath('');
    setTargetUrl('');
    setStartsAt('');
    setExpiresAt('');
    setError('');
    setCopied(false);
    pathInputRef.current?.focus();
  }

  const hasDraft = Boolean(normalizedPath || trimmedTarget);
  const modeLabel = randomSubdomain
    ? t('create.randomModeValue', { length: subdomainLength })
    : t('create.fixedModeValue');

  return (
    <div className="create-layout">
      <form className="card create-form" onSubmit={handleSubmit} aria-label={t('create.title')}>
        <div className="card-body form-stack">
          <div className="field">
            <label className="field-label" htmlFor="target-url">
              {t('create.targetUrl')}
            </label>
            <input
              id="target-url"
              type="url"
              className="mono"
              value={targetUrl}
              onChange={(event) => setTargetUrl(event.target.value)}
              placeholder={t('create.targetPlaceholder')}
              aria-describedby={
                targetUrl && targetUrlError ? 'target-url-help target-url-error' : 'target-url-help'
              }
              aria-invalid={Boolean(targetUrl && targetUrlError)}
            />
            {targetUrl && targetUrlError ? (
              <p id="target-url-error" className="field-error">
                {targetUrlError}
              </p>
            ) : null}
            <p id="target-url-help" className="field-help">
              {t('create.targetHelp')}
            </p>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="link-path">
              {t('create.path')}
            </label>
            <div className={path && pathError ? 'input-group is-invalid' : 'input-group'}>
              {host ? (
                <span className="input-prefix mono" title={baseUrl}>
                  {host}
                </span>
              ) : null}
              <input
                id="link-path"
                ref={pathInputRef}
                className="mono"
                value={path}
                onChange={(event) => setPath(event.target.value)}
                placeholder={t('create.pathPlaceholder')}
                autoComplete="off"
                spellCheck={false}
                aria-describedby={
                  path && pathError ? 'link-path-help link-path-error' : 'link-path-help'
                }
                aria-invalid={Boolean(path && pathError)}
              />
            </div>
            {path && pathError ? (
              <p id="link-path-error" className="field-error">
                {pathError}
              </p>
            ) : null}
            <p id="link-path-help" className="field-help">
              {t('create.pathHelp')}
            </p>
          </div>

          <fieldset className="field">
            <legend className="field-label">{t('create.mode')}</legend>
            <div className="choice-cards">
              <label className={randomSubdomain ? 'choice-card is-selected' : 'choice-card'}>
                <input
                  type="radio"
                  name="redirect-mode"
                  checked={randomSubdomain}
                  onChange={() => setRandomSubdomain(true)}
                />
                <span className="choice-card-icon" aria-hidden="true">
                  <ShuffleIcon />
                </span>
                <span className="choice-card-text">
                  <strong>{t('create.randomSubdomain')}</strong>
                  <small>{t('create.randomChoiceHelp')}</small>
                </span>
              </label>
              <label className={!randomSubdomain ? 'choice-card is-selected' : 'choice-card'}>
                <input
                  type="radio"
                  name="redirect-mode"
                  checked={!randomSubdomain}
                  onChange={() => setRandomSubdomain(false)}
                />
                <span className="choice-card-icon" aria-hidden="true">
                  <PinIcon />
                </span>
                <span className="choice-card-text">
                  <strong>{t('details.fixedMode')}</strong>
                  <small>{t('create.fixedChoiceHelp')}</small>
                </span>
              </label>
            </div>
            {randomSubdomain ? (
              <div className="inline-field">
                <label htmlFor="subdomain-length">{t('create.subdomainLength')}</label>
                <input
                  id="subdomain-length"
                  type="number"
                  min={3}
                  max={32}
                  step={1}
                  value={subdomainLength}
                  aria-invalid={Boolean(lengthError)}
                  onChange={(event) => setSubdomainLength(Number(event.target.value))}
                />
                <span className="muted">{t('create.characters')}</span>
              </div>
            ) : null}
            {lengthError ? <p className="field-error">{lengthError}</p> : null}
          </fieldset>

          <details className="disclosure-plain">
            <summary>
              {t('life.schedule')}
              <span className="tag">{t('create.optional')}</span>
            </summary>
            <ScheduleFields
              id="create-schedule"
              startsAt={startsAt}
              expiresAt={expiresAt}
              onStart={setStartsAt}
              onExpiry={setExpiresAt}
              disabled={submitting}
            />
          </details>

          {error ? (
            <div className="alert alert-error" role="alert">
              {error}
            </div>
          ) : null}
        </div>

        <footer className="card-footer">
          <span className="field-help">{t('create.actionHint')}</span>
          <button className="button button-primary" type="submit" disabled={submitting || !target}>
            <LinkIcon />
            {submitting ? t('create.submitting') : t('create.submit')}
          </button>
        </footer>
      </form>

      <aside className="create-side" aria-live="polite">
        {result ? (
          <section className="card result-card">
            <header className="card-header">
              <span className="badge badge-active">
                <CheckIcon size={12} />
                {t('create.success')}
              </span>
              <button
                className="button button-ghost button-sm"
                type="button"
                onClick={createAnother}
              >
                <CreateIcon />
                {t('create.another')}
              </button>
            </header>
            <div className="card-body form-stack">
              <div>
                <h2 className="result-title">{t('create.resultTitle')}</h2>
                <p className="muted">{t('create.resultDescription')}</p>
              </div>
              <div className="result-url">
                <a className="mono" href={resultShortUrl} target="_blank" rel="noreferrer">
                  {resultShortUrl}
                </a>
              </div>
              <div className="button-row">
                <button className="button button-primary" type="button" onClick={copyShortUrl}>
                  {copied ? <CheckIcon /> : <CopyIcon />}
                  {copied ? t('create.copied') : t('create.copy')}
                </button>
                <a
                  className="button button-secondary"
                  href={resultShortUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  <ExternalLinkIcon />
                  {t('create.open')}
                </a>
                <button
                  className="button button-ghost"
                  type="button"
                  onClick={() => onManage(result.path)}
                >
                  <SearchIcon />
                  {t('create.details')}
                </button>
              </div>
              <dl className="props props-compact">
                <div>
                  <dt>{t('create.targetUrl')}</dt>
                  <dd className="mono break-all">{getLinkTarget(result)}</dd>
                </div>
                <div>
                  <dt>{t('create.mode')}</dt>
                  <dd>
                    {result.randomSubdomain === false
                      ? t('create.fixedModeValue')
                      : t('create.randomModeValue', {
                          length: result.subdomainLength ?? subdomainLength,
                        })}
                  </dd>
                </div>
                <div>
                  <dt>{t('create.responseStatus')}</dt>
                  <dd>
                    <code className="code-chip">{result.statusCode ?? 302}</code>
                  </dd>
                </div>
                <div>
                  <dt>{t('create.linkStatus')}</dt>
                  <dd>
                    <LifecycleBadge record={result} />
                    <LifecycleDates record={result} />
                  </dd>
                </div>
              </dl>
              <QrCode value={resultShortUrl} fileName={result.path} size={112} />
            </div>
          </section>
        ) : (
          <section className="card preview-card">
            <header className="card-header">
              <h2 className="card-title">{t('create.preview')}</h2>
            </header>
            <div className="card-body">
              <div className={hasDraft ? 'preview' : 'preview is-empty'}>
                <div className="preview-short mono">
                  <span className="preview-base">{breakAtSlashes(baseUrl)}</span>
                  <span className="preview-path">
                    {normalizedPath ? breakAtSlashes(normalizedPath) : '…'}
                  </span>
                </div>
                <div className="preview-hop">
                  <CornerDownRightIcon />
                  <span>{t('create.destination')}</span>
                </div>
                <div className="preview-target mono">
                  {trimmedTarget
                    ? breakAtSlashes(previewTarget(trimmedTarget, randomSubdomain, subdomainLength))
                    : '—'}
                </div>
                <div className="preview-tags">
                  <span className="tag">{modeLabel}</span>
                  {startsAt ? <span className="tag">{t('life.startsAt')}</span> : null}
                  {expiresAt ? <span className="tag">{t('life.expiresAt')}</span> : null}
                </div>
              </div>
              {!hasDraft ? <p className="field-help">{t('create.previewEmpty')}</p> : null}
            </div>
          </section>
        )}
      </aside>
    </div>
  );
}
