import { badRequest } from '@/lib/api-response';
import { isLinkStatusCode } from '../../../../packages/contracts/index.mjs';
import { forwardAdminRequest } from '@/lib/admin-api';
import { encodeLinkPath, getLinkPathError, normalizeLinkPath } from '@/lib/link-path';
import { getSubdomainLengthError, getTargetUrlError } from '@/lib/link-validation';

interface RouteContext {
  params: Promise<{ path: string[] }>;
}

async function handleRequest(request: Request, context: RouteContext, method: 'GET' | 'DELETE') {
  const params = await context.params;
  const path = normalizeLinkPath(params.path.join('/'));
  const pathError = getLinkPathError(path);

  if (pathError) return badRequest('INVALID_PATH', pathError);

  const targetId = new URL(request.url).searchParams.get('targetId') ?? '';
  return forwardAdminRequest({
    targetId,
    endpoint: `/links/${encodeLinkPath(path)}`,
    method,
  });
}

export async function PATCH(request: Request, context: RouteContext) {
  const params = await context.params;
  const path = normalizeLinkPath(params.path.join('/'));
  const pathError = getLinkPathError(path);

  if (pathError) return badRequest('INVALID_PATH', pathError);

  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return badRequest('INVALID_JSON', 'api.invalidJson');
  }

  const values = body as Record<string, unknown>;
  const targetId = typeof values.targetId === 'string' ? values.targetId.trim() : '';
  const update: Record<string, unknown> = Object.fromEntries(
    ['startsAt', 'expiresAt', 'restore']
      .filter((key) => key in values)
      .map((key) => [key, values[key]]),
  );

  if ('enabled' in values) {
    if (typeof values.enabled !== 'boolean') {
      return badRequest('INVALID_ENABLED', 'api.invalidEnabled');
    }
    update.enabled = values.enabled;
  }

  if ('targetUrl' in values) {
    const targetUrl = typeof values.targetUrl === 'string' ? values.targetUrl.trim() : '';
    const targetUrlError = getTargetUrlError(targetUrl);
    if (targetUrlError) {
      return badRequest('INVALID_TARGET_URL', targetUrlError);
    }
    update.targetUrl = targetUrl;
  }

  if ('statusCode' in values) {
    if (!isLinkStatusCode(values.statusCode)) {
      return badRequest('INVALID_STATUS_CODE', 'api.invalidStatusCode');
    }
    update.statusCode = values.statusCode;
  }

  if ('subdomainLength' in values) {
    const subdomainLength =
      typeof values.subdomainLength === 'number' ? values.subdomainLength : Number.NaN;
    const subdomainLengthError = getSubdomainLengthError(subdomainLength);
    if (subdomainLengthError) {
      return badRequest('INVALID_SUBDOMAIN_LENGTH', subdomainLengthError);
    }
    update.subdomainLength = subdomainLength;
  }

  if ('expectedUpdatedAt' in values) {
    if (typeof values.expectedUpdatedAt !== 'string' || !values.expectedUpdatedAt) {
      return badRequest('INVALID_UPDATED_AT', 'api.invalidUpdatedAt');
    }
    update.expectedUpdatedAt = values.expectedUpdatedAt;
  }

  if (Object.keys(update).filter((key) => key !== 'expectedUpdatedAt').length === 0) {
    return badRequest('EMPTY_UPDATE', 'api.emptyUpdate');
  }

  return forwardAdminRequest({
    targetId,
    endpoint: `/links/${encodeLinkPath(path)}`,
    method: 'PATCH',
    body: update,
  });
}

export function GET(request: Request, context: RouteContext) {
  return handleRequest(request, context, 'GET');
}

export function DELETE(request: Request, context: RouteContext) {
  return handleRequest(request, context, 'DELETE');
}
