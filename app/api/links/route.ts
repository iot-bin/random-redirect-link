import { badRequest } from '@/lib/api-response';
import { forwardAdminRequest } from '@/lib/admin-api';
import {
  getLinkPathError,
  getLinkPrefixError,
  normalizeLinkPath,
  normalizeLinkPrefix,
} from '@/lib/link-path';
import { getSubdomainLengthError, getTargetUrlError } from '@/lib/link-validation';
import {
  DEFAULT_LIST_LIMIT,
  MAX_LIST_LIMIT,
  MAX_CURSOR_LENGTH,
  isLinkMatch,
  isLinkState,
  isLinkSort,
  isLinkView,
} from '../../../packages/contracts/index.mjs';

function parseListLimit(value: string | null): number | null {
  if (value === null || value === '') return DEFAULT_LIST_LIMIT;
  if (!/^\d+$/.test(value)) return null;

  const limit = Number(value);
  return Number.isSafeInteger(limit) && limit >= 1 && limit <= MAX_LIST_LIMIT ? limit : null;
}

export function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  const targetId = searchParams.get('targetId')?.trim() ?? '';
  const limit = parseListLimit(searchParams.get('limit'));
  const cursor = searchParams.get('cursor')?.trim() ?? '';
  const rawPrefix = searchParams.get('prefix') ?? '';
  const prefix = normalizeLinkPrefix(rawPrefix);

  if (limit === null) {
    return badRequest('INVALID_LIMIT', 'api.invalidLimit');
  }

  if (cursor.length > MAX_CURSOR_LENGTH || (cursor && !/^[A-Za-z0-9_-]+$/.test(cursor))) {
    return badRequest('INVALID_CURSOR', 'api.invalidCursor');
  }

  if (prefix) {
    const prefixError = getLinkPrefixError(prefix);
    if (prefixError) return badRequest('INVALID_PREFIX', prefixError);
  }

  const upstreamQuery = new URLSearchParams({ limit: String(limit) });
  const q = searchParams.get('q')?.trim() ?? '';
  const match = searchParams.get('match') ?? 'contains';
  const state = searchParams.get('state') ?? 'all';
  const sort = searchParams.get('sort') ?? 'path-asc';
  if (
    q.length > 512 ||
    /[\u0000-\u001f\u007f]/.test(q) ||
    !isLinkMatch(match) ||
    !isLinkState(state) ||
    !isLinkSort(sort)
  ) {
    return badRequest('INVALID_SEARCH', 'manager.invalidSearch');
  }
  for (const [key, value] of Object.entries({ q, match, state, sort })) {
    if (searchParams.has(key)) upstreamQuery.set(key, value);
  }
  if (cursor) upstreamQuery.set('cursor', cursor);
  if (prefix) upstreamQuery.set('prefix', prefix);
  const view = searchParams.get('view') ?? 'links';
  if (!isLinkView(view)) return badRequest('INVALID_VIEW', 'api.invalidRequest');
  upstreamQuery.set('view', view);

  return forwardAdminRequest({
    targetId,
    endpoint: `/links?${upstreamQuery.toString()}`,
    method: 'GET',
  });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return badRequest('INVALID_JSON', 'api.invalidJson');
  }

  const values = body as Record<string, unknown>;
  const targetId = typeof values.targetId === 'string' ? values.targetId.trim() : '';
  const path = typeof values.path === 'string' ? normalizeLinkPath(values.path) : '';
  const targetUrl = typeof values.targetUrl === 'string' ? values.targetUrl.trim() : '';
  if (
    Object.prototype.hasOwnProperty.call(values, 'randomSubdomain') &&
    typeof values.randomSubdomain !== 'boolean'
  ) {
    return badRequest('INVALID_RANDOM_SUBDOMAIN', 'api.invalidRandomSubdomain');
  }

  const randomSubdomain = values.randomSubdomain !== false;
  const subdomainLength =
    values.subdomainLength === undefined
      ? 10
      : typeof values.subdomainLength === 'number'
        ? values.subdomainLength
        : Number.NaN;

  const pathError = getLinkPathError(path);
  if (pathError) return badRequest('INVALID_PATH', pathError);

  const targetUrlError = getTargetUrlError(targetUrl);
  if (targetUrlError) return badRequest('INVALID_TARGET_URL', targetUrlError);

  if (randomSubdomain) {
    const subdomainLengthError = getSubdomainLengthError(subdomainLength);
    if (subdomainLengthError) {
      return badRequest('INVALID_SUBDOMAIN_LENGTH', subdomainLengthError);
    }
  }

  return forwardAdminRequest({
    targetId,
    endpoint: '/links',
    method: 'POST',
    body: {
      path,
      targetUrl,
      randomSubdomain,
      ...Object.fromEntries(
        ['startsAt', 'expiresAt'].filter((key) => key in values).map((key) => [key, values[key]]),
      ),
      ...(randomSubdomain ? { subdomainLength } : {}),
    },
  });
}
