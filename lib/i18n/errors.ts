import type { ApiError } from '@/lib/link-types';
import type { Translate } from '@/lib/i18n/LocaleProvider';
import type { MessageKey } from '@/lib/i18n/messages';

const apiMessages: Record<string, MessageKey> = {
  SESSION_EXPIRED: 'api.sessionExpired',
  INVALID_SCHEDULE: 'life.invalid',
  RETENTION_ENDED: 'life.retentionEnded',
  LINK_DELETED: 'life.linkDeleted',
  LINK_NOT_DELETED: 'life.notDeleted',
  RESTORE_EXPIRED: 'life.restoreExpired',
  CONFIG_ERROR: 'auth.notConfigured',
  ACCESS_DENIED: 'auth.denied',
  CONTROL_UNAVAILABLE: 'api.unavailable',
  BACKEND_AUTH_FAILED: 'api.authFailed',
  INVALID_CODE: 'auth.invalidCode',
  PASSWORD_POLICY: 'auth.passwordPolicy',
  RESET_REQUIRED: 'auth.resetRequired',
  AUTH_THROTTLED: 'auth.throttled',
  AUTH_CHALLENGE_UNSUPPORTED: 'auth.unsupported',
  VERSION_CONFLICT: 'api.versionConflict',
  MEMBER_EXISTS: 'control.memberExists',
  MEMBER_REMOVING: 'control.memberRemoving',
  OWNER_PROTECTED: 'control.ownerProtected',
  INVALID_MEMBER: 'control.invalidMember',
  INVALID_CONFIG: 'control.invalidConfig',
  INVALID_SEARCH: 'manager.invalidSearch',
  PASSWORD_NOT_CONFIGURED: 'api.passwordNotConfigured',
  INVALID_REQUEST: 'api.invalidRequest',
  PASSWORD_REQUIRED: 'login.passwordRequired',
  INVALID_PASSWORD: 'api.invalidPassword',
  TARGET_REQUIRED: 'common.chooseEnvironment',
  TARGET_NOT_FOUND: 'api.targetNotFound',
  UPSTREAM_AUTH_FAILED: 'api.authFailed',
  INVALID_CURSOR: 'api.invalidCursor',
  INVALID_LIMIT: 'api.invalidLimit',
  INVALID_PREFIX: 'api.invalidPrefix',
  LIST_INDEX_UNAVAILABLE: 'api.indexUnavailable',
  LINK_VERSION_CONFLICT: 'api.versionConflict',
  LIST_NOT_SUPPORTED: 'api.listUnsupported',
  LINK_NOT_FOUND: 'api.linkNotFound',
  LINK_CONFLICT: 'api.linkConflict',
  UPSTREAM_THROTTLED: 'api.throttled',
  UPSTREAM_ERROR: 'api.upstreamError',
  UPSTREAM_TIMEOUT: 'api.timeout',
  UPSTREAM_UNAVAILABLE: 'api.unavailable',
  INVALID_JSON: 'api.invalidJson',
  INVALID_PATH: 'api.invalidPath',
  INVALID_TARGET_URL: 'api.invalidTargetUrl',
  INVALID_RANDOM_SUBDOMAIN: 'api.invalidRandomSubdomain',
  FIXED_MODE_UNAVAILABLE: 'api.fixedModeUnavailable',
  INVALID_SUBDOMAIN_LENGTH: 'validation.subdomainLength',
  INVALID_ENABLED: 'api.invalidEnabled',
  INVALID_STATUS_CODE: 'api.invalidStatusCode',
  INVALID_UPDATED_AT: 'api.invalidUpdatedAt',
  EMPTY_UPDATE: 'api.emptyUpdate',
  INVALID_BATCH_ACTION: 'api.invalidBatchAction',
  INVALID_PATHS: 'api.invalidPaths',
  BATCH_LIMIT_EXCEEDED: 'api.batchLimit',
};

// Validators return a message key, or '' when the value is valid.
export function translateValidationError(key: MessageKey | '', t: Translate): string {
  return key ? t(key) : '';
}

export function translateApiError(value: unknown, t: Translate, fallback: MessageKey): string {
  return t(getApiErrorKey(value, fallback));
}

export function getApiErrorKey(value: unknown, fallback: MessageKey): MessageKey {
  if (typeof value !== 'object' || value === null) return fallback;

  const { code } = value as ApiError;
  const key = code ? apiMessages[code] : undefined;
  return key ?? fallback;
}
