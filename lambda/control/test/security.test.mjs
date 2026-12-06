import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, parseApiIds } from '../src/index.mjs';
import { HttpError, validateConfig } from '../src/domain.mjs';
const sub = '11111111-1111-4111-8111-111111111111';
const invitedSub = '22222222-2222-4222-8222-222222222222';
const target = {
  id: 'aws-01',
  name: 'One',
  apiId: 'abc123',
  stage: '$default',
  enabled: true,
  redirectBaseUrl: 'https://example.com',
};
const configuration = {
  version: 1,
  site: { title: 'Console', description: 'Links' },
  targets: [target],
  defaultTargetId: 'aws-01',
};
function fixture(role = 'member', grant = 'viewer', options = {}) {
  const records = new Map([
    ['CONFIG', structuredClone(configuration)],
    ['MEMBER#' + sub, { sub, active: true, role, grants: { 'aws-01': grant }, version: 1 }],
    ['OWNER', { sub }],
  ]);
  const calls = [],
    audit = [];
  const db = {
    get: async (k) => records.get(k),
    put: async (k, v, expected) => {
      if (expected !== undefined && (records.get(k)?.version ?? 0) !== expected)
        throw new HttpError(409, 'VERSION_CONFLICT');
      records.set(k, v);
    },
    delete: async (k, expected) => {
      if (expected !== undefined && records.get(k)?.version !== expected)
        throw new HttpError(409, 'VERSION_CONFLICT');
      records.delete(k);
    },
    audit: async (a) => audit.push(a),
    listMembers: async () =>
      [...records].filter(([k]) => k.startsWith('MEMBER#')).map(([, v]) => v),
    listAudit: async () => ({ entries: audit, nextSk: null }),
  };
  const users = {
    exists: async () => true,
    invite: async () => ({ sub: invitedSub, created: true }),
    remove: async (removedSub) => removed.push(removedSub),
    ...options.users,
  };
  const removed = [];
  const handler = createHandler({
    db,
    upstream: async (...args) => {
      calls.push(args);
      return { statusCode: 200, payload: { ok: true } };
    },
    users,
    apiIds: ['abc123'],
    region: 'ap-southeast-1',
    clientId: 'client',
    issuer: 'issuer',
    now: () => 1000000,
    logger: { error() {} },
  });
  const event = (method = 'GET', path = '/me', body, claims = {}) => ({
    rawPath: path,
    body: body === undefined ? undefined : JSON.stringify(body),
    requestContext: {
      http: { method },
      authorizer: {
        jwt: {
          claims: {
            sub,
            token_use: 'access',
            client_id: 'client',
            iss: 'issuer',
            exp: 2000,
            origin_jti: 'session-one',
            ...claims,
          },
        },
      },
    },
  });
  return { handler, event, records, calls, audit, db, removed };
}
test('rejects absent authorizer, ID tokens, wrong clients and missing expiry', async () => {
  const f = fixture();
  assert.equal(
    (await f.handler({ rawPath: '/me', requestContext: { http: { method: 'GET' } } })).statusCode,
    401,
  );
  for (const claims of [
    { token_use: 'id' },
    { client_id: 'other' },
    { exp: undefined },
    { exp: 999 },
    { iss: 'evil' },
  ])
    assert.equal((await f.handler(f.event('GET', '/me', undefined, claims))).statusCode, 401);
  assert.equal(f.calls.length, 0);
});
test('search options are forwarded only after environment authorization', async () => {
  const f = fixture();
  const query = {
    q: 'example.com',
    match: 'contains',
    state: 'active',
    sort: 'path-desc',
    view: 'links',
    limit: '25',
  };
  const request = {
    ...f.event('GET', '/targets/aws-01/links'),
    queryStringParameters: { ...query, arbitraryUrl: 'https://invalid.example' },
  };
  assert.equal((await f.handler(request)).statusCode, 200);
  assert.deepEqual(f.calls[0][3], query);
  f.records.get('MEMBER#' + sub).grants = {};
  assert.equal((await f.handler(request)).statusCode, 403);
  assert.equal(f.calls.length, 1);
});

test('public configuration contains no API IDs or membership data', async () => {
  const f = fixture();
  const r = await f.handler({
    rawPath: '/public/site',
    requestContext: { http: { method: 'GET' } },
  });
  assert.deepEqual(JSON.parse(r.body), {
    ...configuration.site,
    region: 'ap-southeast-1',
    cognitoClientId: 'client',
  });
});
test('viewer can read own environment but cannot mutate, batch or cross environments', async () => {
  const f = fixture();
  assert.equal((await f.handler(f.event('GET', '/targets/aws-01/links'))).statusCode, 200);
  for (const [method, path] of [
    ['POST', '/targets/aws-01/links'],
    ['POST', '/targets/aws-01/links/batch'],
    ['PATCH', '/targets/aws-01/links/x'],
    ['DELETE', '/targets/aws-01/links/x'],
    ['GET', '/targets/aws-02/links'],
  ])
    assert.equal((await f.handler(f.event(method, path, {}))).statusCode, 403);
  assert.equal(f.calls.length, 1);
});
test('permissions are checked again after member revocation', async () => {
  const f = fixture();
  await f.handler(f.event());
  f.records.get('MEMBER#' + sub).active = false;
  assert.equal((await f.handler(f.event())).statusCode, 403);
});
test('disabled Cognito users are rejected even with an unexpired token', async () => {
  const f = fixture();
  const handler = createHandler({
    db: f.db,
    users: { exists: async () => false },
    clientId: 'client',
    issuer: 'issuer',
    now: () => 1000000,
  });
  assert.equal((await handler(f.event())).statusCode, 403);
});
test('logout revokes the token family including subsequent refresh tokens', async () => {
  const f = fixture();
  assert.equal((await f.handler(f.event('POST', '/session/revoke'))).statusCode, 200);
  assert.equal((await f.handler(f.event())).statusCode, 401);
  assert.equal(
    (await f.handler(f.event('GET', '/me', undefined, { origin_jti: 'new-login' }))).statusCode,
    200,
  );
});
test('me filters environments and never exposes backend coordinates', async () => {
  const f = fixture();
  f.records.get('CONFIG').targets.push({ ...target, id: 'aws-02' });
  const result = JSON.parse((await f.handler(f.event())).body);
  assert.equal(result.targets.length, 1);
  assert.equal(result.targets[0].canWrite, false);
  assert.equal(result.targets[0].apiId, undefined);
});
test('editor writes have a durable attempt and result; bodies with URLs are not logged', async () => {
  const f = fixture('member', 'editor');
  assert.equal(
    (
      await f.handler(
        f.event('POST', '/targets/aws-01/links', {
          path: 'a',
          targetUrl: 'https://private.example',
        }),
      )
    ).statusCode,
    200,
  );
  assert.deepEqual(
    f.audit.map((a) => a.phase),
    ['attempt', 'result'],
  );
  assert.equal(JSON.stringify(f.audit).includes('private.example'), false);
});
test('audit failure before dispatch prevents the mutation', async () => {
  const f = fixture('member', 'editor');
  f.db.audit = async () => {
    throw new Error('unavailable');
  };
  assert.equal((await f.handler(f.event('POST', '/targets/aws-01/links', {}))).statusCode, 503);
  assert.equal(f.calls.length, 0);
});
test('members cannot change configuration, permissions or inspect audits', async () => {
  const f = fixture();
  for (const path of ['/config', '/members', '/audit'])
    assert.equal((await f.handler(f.event('GET', path))).statusCode, 403);
});
test('owner and current admin cannot be disabled by the member editor', async () => {
  const f = fixture('admin');
  assert.equal(
    (
      await f.handler(
        f.event('PUT', '/members', { sub, active: false, role: 'member', grants: {}, version: 1 }),
      )
    ).statusCode,
    409,
  );
});
test('configuration rejects arbitrary signing hosts, duplicate targets and invalid defaults', () => {
  assert.equal(validateConfig(configuration, ['abc123']).version, 2);
  for (const input of [
    { ...configuration, targets: [{ ...target, apiId: 'evil.com' }] },
    { ...configuration, targets: [target, target] },
    { ...configuration, targets: [{ ...target, stage: '../bad' }] },
    { ...configuration, defaultTargetId: 'missing' },
  ])
    assert.throws(() => validateConfig(input, ['abc123']));
});
test('rejects path traversal before signing upstream requests', async () => {
  const f = fixture('admin');
  for (const path of [
    '/targets/aws-01/links/../config',
    '/targets/aws-01/links/%2e%2e/config',
    '/targets/aws-01/links/%2fadmin',
    '/targets/aws-01/links/%ZZ',
  ])
    assert.equal((await f.handler(f.event('GET', path))).statusCode, 400);
  assert.equal(f.calls.length, 0);
});
test('configuration rejects missing or incorrectly typed identifiers', () => {
  for (const key of ['id', 'apiId', 'stage']) {
    for (const value of [undefined, null, 1, {}]) {
      assert.throws(() =>
        validateConfig({ ...configuration, targets: [{ ...target, [key]: value }] }, ['abc123']),
      );
    }
  }
  assert.throws(() => validateConfig({ ...configuration, defaultTargetId: 42 }, ['abc123']));
});

test('inviting an existing member returns a conflict without touching Cognito', async () => {
  const f = fixture('admin', 'editor', {
    users: { invite: async () => ({ sub, created: false }) },
  });
  const r = await f.handler(f.event('POST', '/members', { email: 'owner@example.com' }));
  assert.equal(r.statusCode, 409);
  assert.equal(JSON.parse(r.body).code, 'MEMBER_EXISTS');
  assert.deepEqual(f.removed, []);
});
test('inviting an orphaned Cognito account adopts it as a member', async () => {
  const f = fixture('admin', 'editor', {
    users: { invite: async () => ({ sub: invitedSub, created: false }) },
  });
  const r = await f.handler(f.event('POST', '/members', { email: ' new@example.com ' }));
  assert.equal(r.statusCode, 200);
  assert.equal(f.records.get('MEMBER#' + invitedSub).email, 'new@example.com');
  assert.equal(f.audit.at(-1).subject, invitedSub);
});
test('a failed membership write rolls back the Cognito account it created', async () => {
  const f = fixture('admin', 'editor');
  const put = f.db.put;
  f.db.put = async (k, ...rest) => {
    if (k.startsWith('MEMBER#'))
      throw Object.assign(new Error('boom'), { name: 'InternalServerError' });
    return put(k, ...rest);
  };
  const r = await f.handler(f.event('POST', '/members', { email: 'new@example.com' }));
  assert.equal(r.statusCode, 503);
  assert.deepEqual(f.removed, [invitedSub]);
});
test('admins can remove members, but never the owner or themselves', async () => {
  const f = fixture('admin', 'editor');
  f.records.set('MEMBER#' + invitedSub, {
    sub: invitedSub,
    active: true,
    role: 'member',
    grants: {},
    version: 3,
  });
  f.records.set('PREF#' + invitedSub, { pageSize: 25 });
  assert.equal(
    (await f.handler(f.event('DELETE', '/members', { sub: invitedSub, version: 2 }))).statusCode,
    409,
  );
  assert.ok(f.records.has('MEMBER#' + invitedSub));
  assert.equal(
    (await f.handler(f.event('DELETE', '/members', { sub: invitedSub, version: 3 }))).statusCode,
    200,
  );
  assert.ok(!f.records.has('MEMBER#' + invitedSub));
  assert.ok(!f.records.has('PREF#' + invitedSub));
  assert.deepEqual(f.removed, [invitedSub]);
  const self = await f.handler(f.event('DELETE', '/members', { sub, version: 1 }));
  assert.equal(JSON.parse(self.body).code, 'OWNER_PROTECTED');
  assert.equal(
    (await f.handler(f.event('DELETE', '/members', { sub: 'nope', version: 1 }))).statusCode,
    400,
  );
});
test('members cannot remove other members', async () => {
  const f = fixture('member', 'editor');
  assert.equal(
    (await f.handler(f.event('DELETE', '/members', { sub: invitedSub, version: 1 }))).statusCode,
    403,
  );
  assert.deepEqual(f.removed, []);
});
test('removing an environment prunes grants so a re-added ID starts without access', async () => {
  const f = fixture('admin', 'editor');
  f.records.set('MEMBER#' + invitedSub, {
    sub: invitedSub,
    active: true,
    role: 'member',
    grants: { 'aws-01': 'viewer', 'aws-02': 'editor' },
    version: 1,
  });
  f.records.get('CONFIG').targets.push({ ...target, id: 'aws-02' });
  const next = { ...configuration, targets: [target], version: 1 };
  assert.equal((await f.handler(f.event('PUT', '/config', next))).statusCode, 200);
  assert.deepEqual(f.records.get('MEMBER#' + invitedSub).grants, { 'aws-01': 'viewer' });
  assert.equal(f.records.get('MEMBER#' + invitedSub).version, 2);
});
test('successful Cognito lookups are cached, failed ones are not', async () => {
  let lookups = 0;
  let enabled = true;
  let time = 1000000;
  const f = fixture();
  const handler = createHandler({
    db: f.db,
    users: { exists: async () => (lookups++, enabled) },
    clientId: 'client',
    issuer: 'issuer',
    identityCacheMs: 60000,
    now: () => time,
  });
  await handler(f.event());
  await handler(f.event());
  assert.equal(lookups, 1);
  enabled = false;
  time += 60001;
  assert.equal((await handler(f.event('GET', '/me', undefined, { exp: 5000 }))).statusCode, 403);
  assert.equal((await handler(f.event('GET', '/me', undefined, { exp: 5000 }))).statusCode, 403);
  assert.equal(lookups, 3);
});
test('audit listing is paginated and validates its query', async () => {
  const f = fixture('admin', 'editor');
  const queries = [];
  f.db.listAudit = async (query) => (
    queries.push(query),
    { entries: [], nextSk: '2026-01-01#a#result' }
  );
  const request = (query) => ({ ...f.event('GET', '/audit'), queryStringParameters: query });
  const first = JSON.parse(
    (await f.handler(request({ limit: '10', actor: invitedSub, targetId: 'aws-01' }))).body,
  );
  assert.equal(queries[0].limit, 10);
  assert.equal(queries[0].actor, invitedSub);
  assert.equal(queries[0].targetId, 'aws-01');
  await f.handler(request({ cursor: first.nextCursor }));
  assert.equal(queries[1].startSk, '2026-01-01#a#result');
  assert.equal(queries[1].limit, 50);
  for (const query of [
    { limit: '0' },
    { limit: '101' },
    { cursor: 'bad cursor' },
    { cursor: 'e30' },
    { actor: 'x' },
  ])
    assert.equal((await f.handler(request(query))).statusCode, 400);
});
test('empty API ID entries are ignored', () => {
  assert.deepEqual(parseApiIds(''), []);
  assert.deepEqual(parseApiIds(' abc123 ,,def456'), ['abc123', 'def456']);
});

test('a member removal that fails part-way stays listed and a retry finishes it', async () => {
  let cognitoDown = true;
  const f = fixture('admin', 'editor', {
    users: {
      remove: async (removedSub) => {
        if (cognitoDown)
          throw Object.assign(new Error('throttled'), { name: 'TooManyRequestsException' });
        f.removed.push(removedSub);
      },
    },
  });
  f.records.set('MEMBER#' + invitedSub, {
    sub: invitedSub,
    email: 'gone@example.com',
    active: true,
    role: 'member',
    grants: { 'aws-01': 'viewer' },
    version: 3,
  });
  const remove = (version) =>
    f.handler(f.event('DELETE', '/members', { sub: invitedSub, version }));
  assert.equal((await remove(3)).statusCode, 503);
  const marker = f.records.get('MEMBER#' + invitedSub);
  assert.equal(marker.active, false);
  assert.equal(marker.removing, true);
  assert.equal(marker.version, 4);
  assert.equal(marker.email, 'gone@example.com');
  // The marker blocks edits that would silently cancel the removal.
  const edit = await f.handler(f.event('PUT', '/members', { ...marker, active: true }));
  assert.equal(JSON.parse(edit.body).code, 'MEMBER_REMOVING');
  // Retrying with the stale version conflicts; the refreshed version completes cleanup.
  assert.equal((await remove(3)).statusCode, 409);
  cognitoDown = false;
  assert.equal((await remove(4)).statusCode, 200);
  assert.ok(!f.records.has('MEMBER#' + invitedSub));
  assert.deepEqual(f.removed, [invitedSub]);
});
