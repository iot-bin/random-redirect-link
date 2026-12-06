import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DeleteCommand,
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
} from '@aws-sdk/lib-dynamodb';
import { HttpError } from './domain.mjs';
import { auditCutoff, auditPurgeAt } from './audit-retention.mjs';
const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region: process.env.AWS_REGION }), {
  marshallOptions: { removeUndefinedValues: true },
});
const pk = 'WS#' + process.env.WORKSPACE_ID;
const table = process.env.CONFIG_TABLE;
const auditRetentionDays = Number(process.env.AUDIT_RETENTION_DAYS ?? 30);
const MAX_AUDIT_PAGES = 5;
const FILTERED_AUDIT_PAGE_SIZE = 200;
const strip = (item) =>
  item && Object.fromEntries(Object.entries(item).filter(([k]) => !['pk', 'sk'].includes(k)));
export const repository = {
  async get(sk) {
    const r = await client.send(
      new GetCommand({ TableName: table, Key: { pk, sk }, ConsistentRead: true }),
    );
    return strip(r.Item);
  },
  async put(sk, item, expectedVersion) {
    try {
      await client.send(
        new PutCommand({
          TableName: table,
          Item: { ...item, pk, sk },
          ...(expectedVersion === undefined
            ? {}
            : expectedVersion === 0
              ? { ConditionExpression: 'attribute_not_exists(pk)' }
              : {
                  ConditionExpression: '#v = :v',
                  ExpressionAttributeNames: { '#v': 'version' },
                  ExpressionAttributeValues: { ':v': expectedVersion },
                }),
        }),
      );
    } catch (e) {
      if (e.name === 'ConditionalCheckFailedException')
        throw new HttpError(409, 'VERSION_CONFLICT');
      throw e;
    }
  },
  async delete(sk, expectedVersion) {
    try {
      await client.send(
        new DeleteCommand({
          TableName: table,
          Key: { pk, sk },
          ...(expectedVersion === undefined
            ? {}
            : {
                ConditionExpression: '#v = :v',
                ExpressionAttributeNames: { '#v': 'version' },
                ExpressionAttributeValues: { ':v': expectedVersion },
              }),
        }),
      );
    } catch (e) {
      if (e.name === 'ConditionalCheckFailedException')
        throw new HttpError(409, 'VERSION_CONFLICT');
      throw e;
    }
  },
  async listMembers() {
    const items = [];
    let key;
    do {
      const r = await client.send(
        new QueryCommand({
          TableName: table,
          KeyConditionExpression: 'pk = :pk AND begins_with(sk, :prefix)',
          ExpressionAttributeValues: { ':pk': pk, ':prefix': 'MEMBER#' },
          ConsistentRead: true,
          ExclusiveStartKey: key,
        }),
      );
      items.push(...r.Items.map(strip));
      key = r.LastEvaluatedKey;
    } while (key);
    return items;
  },
  async audit(item) {
    await client.send(
      new PutCommand({
        TableName: process.env.AUDIT_TABLE,
        Item: {
          ...item,
          pk,
          sk: item.at + '#' + item.id + '#' + item.phase,
          purgeAt: auditPurgeAt(item.at, auditRetentionDays),
        },
      }),
    );
  },
  // Newest first. Filters run server-side, so one page may need several bounded queries.
  async listAudit({ now = Date.now(), limit, startSk, actor, targetId } = {}) {
    const names = {};
    const values = { ':pk': pk, ':cutoff': auditCutoff(now, auditRetentionDays) };
    const filters = [];
    for (const [field, value] of Object.entries({ actor, targetId })) {
      if (!value) continue;
      names['#' + field] = field;
      values[':' + field] = value;
      filters.push('#' + field + ' = :' + field);
    }
    const entries = [];
    let key = startSk ? { pk, sk: startSk } : undefined;
    for (let page = 0; page < MAX_AUDIT_PAGES; page++) {
      const r = await client.send(
        new QueryCommand({
          TableName: process.env.AUDIT_TABLE,
          KeyConditionExpression: 'pk = :pk AND sk >= :cutoff',
          ...(filters.length
            ? { FilterExpression: filters.join(' AND '), ExpressionAttributeNames: names }
            : {}),
          ExpressionAttributeValues: values,
          ScanIndexForward: false,
          Limit: filters.length ? FILTERED_AUDIT_PAGE_SIZE : limit - entries.length,
          ExclusiveStartKey: key,
        }),
      );
      entries.push(...r.Items);
      key = r.LastEvaluatedKey;
      if (!key || entries.length >= limit) break;
    }
    // Over-read filtered pages resume after the last entry actually returned.
    const page = entries.slice(0, limit);
    const nextSk = entries.length > limit ? page.at(-1).sk : (key?.sk ?? null);
    return { entries: page.map(strip), nextSk };
  },
};
