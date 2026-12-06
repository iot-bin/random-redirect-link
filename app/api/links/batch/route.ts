import { badRequest } from '@/lib/api-response';
import { forwardAdminRequest } from '@/lib/admin-api';
import { getLinkPathError, normalizeLinkPath } from '@/lib/link-path';
import { isLinkBatchAction } from '@/lib/link-contracts';
import { MAX_BATCH_SIZE } from '../../../../packages/contracts/index.mjs';

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return badRequest('INVALID_JSON', 'api.invalidJson');
  }

  const values = body as Record<string, unknown>;
  const targetId = typeof values.targetId === 'string' ? values.targetId.trim() : '';
  const action = values.action;
  if (!isLinkBatchAction(action)) {
    return badRequest('INVALID_BATCH_ACTION', 'api.invalidBatchAction');
  }
  if (!Array.isArray(values.paths) || values.paths.length === 0) {
    return badRequest('INVALID_PATHS', 'api.invalidPaths');
  }
  if (values.paths.length > MAX_BATCH_SIZE) {
    return badRequest('BATCH_LIMIT_EXCEEDED', 'api.batchLimit');
  }

  const paths: string[] = [];
  const seen = new Set<string>();

  for (const value of values.paths) {
    if (typeof value !== 'string') {
      return badRequest('INVALID_PATHS', 'api.invalidPaths');
    }

    const path = normalizeLinkPath(value);
    const pathError = getLinkPathError(path);
    if (pathError) return badRequest('INVALID_PATHS', pathError);

    if (!seen.has(path)) {
      seen.add(path);
      paths.push(path);
    }
  }

  return forwardAdminRequest({
    targetId,
    endpoint: '/links/batch',
    method: 'POST',
    body: { action, paths },
  });
}
