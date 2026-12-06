import { fail } from './domain.mjs';

export const DEFAULT_AUDIT_LIMIT = 50;
export const MAX_AUDIT_LIMIT = 100;
const MAX_CURSOR_LENGTH = 2048;

export function encodeAuditCursor(sk) {
  return sk ? Buffer.from(JSON.stringify({ v: 1, sk }), 'utf8').toString('base64url') : null;
}

function decodeAuditCursor(value) {
  if (value === undefined || value === '') return undefined;
  if (
    typeof value !== 'string' ||
    value.length > MAX_CURSOR_LENGTH ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  )
    fail(400, 'INVALID_CURSOR');
  let decoded;
  try {
    decoded = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
  } catch {
    fail(400, 'INVALID_CURSOR');
  }
  if (decoded?.v !== 1 || typeof decoded.sk !== 'string' || !decoded.sk || decoded.sk.length > 512)
    fail(400, 'INVALID_CURSOR');
  return decoded.sk;
}

export function parseAuditQuery(query = {}) {
  let limit = DEFAULT_AUDIT_LIMIT;
  if (query.limit !== undefined) {
    if (!/^\d+$/.test(query.limit)) fail(400, 'INVALID_LIMIT');
    limit = Number(query.limit);
    if (limit < 1 || limit > MAX_AUDIT_LIMIT) fail(400, 'INVALID_LIMIT');
  }
  const actor = query.actor || undefined;
  if (actor !== undefined && !/^[a-f0-9-]{36}$/i.test(actor)) fail(400, 'INVALID_REQUEST');
  const targetId = query.targetId || undefined;
  if (targetId !== undefined && !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(targetId))
    fail(400, 'INVALID_REQUEST');
  return { limit, startSk: decodeAuditCursor(query.cursor), actor, targetId };
}
