import './runtime.mjs';
import { randomUUID } from 'node:crypto';
import { repository } from './repository.mjs';
import { callUpstream } from './upstream.mjs';
import { identity } from './identity.mjs';
import { encodeAuditCursor, parseAuditQuery } from './audit-query.mjs';
import {
  HttpError,
  fail,
  json,
  parseBody,
  isAdmin,
  allowed,
  staleGrantIds,
  validateConfig,
  validateMember,
  validateMemberRemoval,
} from './domain.mjs';
import { LINK_QUERY_KEYS, MAX_BATCH_SIZE } from './link-contracts.mjs';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ADMIN_PATHS = ['/config', '/members', '/audit'];

// Positive Cognito lookups are cached per Lambda instance so that every request does not
// spend AdminGetUser quota. Membership and session revocation are still read on every
// request, so console changes apply immediately; disabling a user directly in Cognito
// takes effect within this window.
export const IDENTITY_CACHE_MS = 60_000;

export const parseApiIds = (value) =>
  String(value ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);

function createIdentityCache(users, ttlMs, now) {
  const verifiedUntil = new Map();
  return {
    async exists(sub) {
      if ((verifiedUntil.get(sub) ?? 0) > now()) return true;
      const exists = await users.exists(sub);
      if (exists && ttlMs > 0) verifiedUntil.set(sub, now() + ttlMs);
      else verifiedUntil.delete(sub);
      return exists;
    },
    forget(sub) {
      verifiedUntil.delete(sub);
    },
  };
}

export function createHandler({
  db = repository,
  upstream = callUpstream,
  users = identity,
  apiIds = parseApiIds(process.env.BACKEND_API_IDS),
  clientId = process.env.CLIENT_ID,
  region = process.env.AWS_REGION,
  issuer = 'https://cognito-idp.' +
    process.env.AWS_REGION +
    '.amazonaws.com/' +
    process.env.USER_POOL_ID,
  identityCacheMs = IDENTITY_CACHE_MS,
  now = Date.now,
  logger = console,
} = {}) {
  const knownUsers = createIdentityCache(users, identityCacheMs, now);
  const logError = (event, error, extra = {}) =>
    logger.error(
      JSON.stringify({
        requestId: event.requestContext?.requestId,
        errorName: error?.name ?? 'Error',
        ...extra,
      }),
    );

  // Removing an environment must not leave grants that silently return if an
  // environment with the same ID is added later. A concurrent member edit wins the
  // version check; its own validation already rejects grants to unknown environments.
  async function pruneStaleGrants(event, config) {
    for (const member of await db.listMembers()) {
      const stale = staleGrantIds(member, config);
      if (!stale.length) continue;
      const grants = { ...member.grants };
      for (const id of stale) delete grants[id];
      try {
        await db.put(
          'MEMBER#' + member.sub,
          { ...member, grants, version: member.version + 1 },
          member.version,
        );
      } catch (error) {
        logError(event, error, { operation: 'pruneStaleGrants' });
      }
    }
  }

  return async (event) => {
    const method = event.requestContext?.http?.method;
    const path = event.rawPath;
    let audit;
    const record = async (phase, extra = {}) =>
      db.audit({ ...audit, phase, ...extra, at: new Date(now()).toISOString() });
    const beginAudit = async (entry) => {
      audit = { id: randomUUID(), ...entry };
      await record('attempt');
    };

    async function inviteMember(body) {
      const email = typeof body.email === 'string' ? body.email.trim() : '';
      if (!email || email.length > 254 || !EMAIL_PATTERN.test(email)) fail(400, 'INVALID_MEMBER');
      await record('attempt');
      const { sub, created } = await users.invite(email);
      audit.subject = sub;
      if (!created && (await db.get('MEMBER#' + sub))) fail(409, 'MEMBER_EXISTS');
      try {
        await db.put(
          'MEMBER#' + sub,
          { sub, email, active: true, role: 'member', grants: {}, version: 1 },
          0,
        );
      } catch (error) {
        if (error instanceof HttpError && error.code === 'VERSION_CONFLICT')
          fail(409, 'MEMBER_EXISTS');
        // Do not leave a Cognito account without a membership record behind.
        if (created) {
          await users
            .remove(sub)
            .catch((rollbackError) =>
              logError(event, rollbackError, { operation: 'inviteRollback' }),
            );
        }
        throw error;
      }
    }

    async function administer(claims, config) {
      if (method === 'GET') {
        if (path === '/config') return json(200, { ...config, allowedApiIds: apiIds });
        if (path === '/members') {
          const [members, owner] = await Promise.all([db.listMembers(), db.get('OWNER')]);
          return json(200, { members, ownerSub: owner?.sub });
        }
        const query = parseAuditQuery(event.queryStringParameters ?? {});
        const { entries, nextSk } = await db.listAudit({ now: now(), ...query });
        return json(200, { entries, nextCursor: encodeAuditCursor(nextSk) });
      }
      const allowedMethods =
        path === '/config' ? ['PUT'] : path === '/members' ? ['PUT', 'POST', 'DELETE'] : [];
      if (!allowedMethods.includes(method)) fail(405, 'METHOD_NOT_ALLOWED');
      const body = parseBody(event);
      audit = { id: randomUUID(), actor: claims.sub, operation: method + ' ' + path };

      if (path === '/config') {
        const next = validateConfig(body, apiIds);
        await record('attempt');
        await db.put('CONFIG', next, body.version);
        await pruneStaleGrants(event, next);
      } else if (method === 'POST') {
        await inviteMember(body);
      } else {
        const ownerSub = (await db.get('OWNER'))?.sub;
        if (method === 'PUT') {
          const next = validateMember(body, config);
          if (next.sub === ownerSub || next.sub === claims.sub) fail(409, 'OWNER_PROTECTED');
          const current = await db.get('MEMBER#' + next.sub);
          if (current?.removing) fail(409, 'MEMBER_REMOVING');
          if (!(await users.exists(next.sub))) fail(400, 'INVALID_MEMBER');
          audit.subject = next.sub;
          await record('attempt');
          await db.put('MEMBER#' + next.sub, { ...next, email: current?.email }, body.version);
        } else {
          const { sub, version } = validateMemberRemoval(body);
          if (sub === ownerSub || sub === claims.sub) fail(409, 'OWNER_PROTECTED');
          const current = await db.get('MEMBER#' + sub);
          if (current?.version !== version) fail(409, 'VERSION_CONFLICT');
          audit.subject = sub;
          await record('attempt');
          // Revoke access with a durable removal marker first. The membership record is
          // deleted last, so a removal that fails part-way stays listed and retryable;
          // the preference and Cognito deletions are idempotent.
          const removing = { ...current, active: false, removing: true, version: version + 1 };
          await db.put('MEMBER#' + sub, removing, version);
          knownUsers.forget(sub);
          await db.delete('PREF#' + sub);
          await users.remove(sub);
          await db.delete('MEMBER#' + sub, removing.version);
        }
      }
      await record('result', { status: 200 });
      return json(200, { success: true });
    }

    async function proxyLinks(claims, member, config) {
      const match = /^\/targets\/([a-z0-9][a-z0-9_-]{0,63})(\/links(?:\/.*)?)$/.exec(path ?? '');
      if (!match) fail(404, 'ROUTE_NOT_FOUND');
      const [, id, endpoint] = match;
      try {
        const unsafe = endpoint.split('/').some((segment) => {
          const decoded = decodeURIComponent(segment);
          return ['.', '..'].includes(decoded) || /[\\/]/.test(decoded);
        });
        if (unsafe) fail(400, 'INVALID_PATH');
      } catch (e) {
        if (e instanceof HttpError) throw e;
        fail(400, 'INVALID_PATH');
      }
      const valid =
        endpoint === '/links'
          ? ['GET', 'POST'].includes(method)
          : endpoint === '/links/batch'
            ? method === 'POST'
            : ['GET', 'PATCH', 'DELETE'].includes(method);
      if (!valid) fail(405, 'METHOD_NOT_ALLOWED');
      const write = method !== 'GET';
      if (!allowed(member, id, write)) fail(403, 'ACCESS_DENIED');
      const target = config.targets.find((t) => t.id === id && t.enabled);
      if (!target || !apiIds.includes(target.apiId)) fail(404, 'TARGET_NOT_FOUND');
      const body = ['POST', 'PATCH'].includes(method) ? parseBody(event) : undefined;
      const query = {};
      for (const key of LINK_QUERY_KEYS) {
        if (event.queryStringParameters?.[key] !== undefined)
          query[key] = event.queryStringParameters[key];
      }
      if (write) {
        await beginAudit({
          actor: claims.sub,
          targetId: id,
          operation: method,
          path: endpoint,
          ...(Array.isArray(body?.paths)
            ? { paths: body.paths.slice(0, MAX_BATCH_SIZE), action: body.action }
            : {}),
        });
      }
      const response = await upstream(target, endpoint, method, query, body);
      if (write) await record('result', { status: response.statusCode });
      return json(response.statusCode, response.payload);
    }

    try {
      if (method === 'GET' && path === '/public/site') {
        const config = await db.get('CONFIG');
        return json(200, {
          title: config?.site?.title ?? '',
          description: config?.site?.description ?? '',
          region,
          cognitoClientId: clientId,
        });
      }
      // Claims originate exclusively from API Gateway's JWT authorizer, never request headers/body.
      const claims = event.requestContext?.authorizer?.jwt?.claims;
      if (
        !claims?.sub ||
        claims.token_use !== 'access' ||
        claims.client_id !== clientId ||
        claims.iss !== issuer ||
        !Number.isFinite(Number(claims.exp)) ||
        Number(claims.exp) <= now() / 1000 ||
        !claims.origin_jti
      )
        fail(401, 'SESSION_EXPIRED');
      // Independent consistent reads run in parallel to keep request latency low.
      const [revoked, member, config] = await Promise.all([
        db.get('SESSION#' + claims.origin_jti),
        db.get('MEMBER#' + claims.sub),
        db.get('CONFIG'),
      ]);
      if (revoked) fail(401, 'SESSION_EXPIRED');
      if (path === '/session/revoke' && method === 'POST') {
        await db.put('SESSION#' + claims.origin_jti, {
          purgeAt: Math.ceil(now() / 1000) + 8 * 86400,
        });
        return json(200, { success: true });
      }
      if (!member?.active || !(await knownUsers.exists(claims.sub))) fail(403, 'ACCESS_DENIED');
      if (!config) fail(503, 'CONFIG_ERROR');
      if (method === 'GET' && path === '/me') {
        const targets = config.targets
          .filter((t) => t.enabled && allowed(member, t.id))
          .map((t) => ({
            id: t.id,
            name: t.name,
            redirectBaseUrl: t.redirectBaseUrl,
            canWrite: allowed(member, t.id, true),
          }));
        const preferences = (await db.get('PREF#' + claims.sub)) ?? {};
        const candidate = preferences.targetId || config.defaultTargetId;
        return json(200, {
          targets,
          defaultTargetId: targets.some((t) => t.id === candidate)
            ? candidate
            : (targets[0]?.id ?? null),
          preferences,
          site: config.site,
          user: { sub: claims.sub, role: member.role },
        });
      }
      if (method === 'PUT' && path === '/preferences') {
        const b = parseBody(event);
        if (
          !config.targets.some((t) => t.id === b.targetId && t.enabled && allowed(member, t.id)) ||
          ![10, 25, 50].includes(b.pageSize)
        )
          fail(400, 'INVALID_REQUEST');
        const preferences = { targetId: b.targetId, pageSize: b.pageSize };
        await db.put('PREF#' + claims.sub, preferences);
        return json(200, preferences);
      }
      if (ADMIN_PATHS.includes(path)) {
        if (!isAdmin(member)) fail(403, 'ACCESS_DENIED');
        return await administer(claims, config);
      }
      return await proxyLinks(claims, member, config);
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 503;
      if (audit) {
        try {
          await record('error', { status });
        } catch {
          /* The durable attempt remains for reconciliation. */
        }
      }
      if (!(error instanceof HttpError)) logError(event, error);
      return json(status, {
        code: error instanceof HttpError ? error.code : 'CONTROL_UNAVAILABLE',
        error: error instanceof HttpError ? error.code : 'Management service unavailable',
      });
    }
  };
}

export const handler = createHandler();
