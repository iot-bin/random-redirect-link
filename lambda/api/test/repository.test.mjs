import test from "node:test";
import assert from "node:assert/strict";

process.env.TABLE_NAME = "test-table";
const { ddb } = await import("../src/dynamodb.mjs");
const { getLinkByPath } = await import("../src/repository.mjs");

test("redirect lookups use eventually consistent reads", async (t) => {
  t.mock.method(ddb, "send", async (command) => {
    assert.equal(command.constructor.name, "GetCommand");
    assert.deepEqual(command.input.Key, { path: "promo" });
    assert.equal(command.input.TableName, "test-table");
    assert.notEqual(command.input.ConsistentRead, true);
    return { Item: { path: "promo" } };
  });
  assert.deepEqual(await getLinkByPath("promo"), { path: "promo" });
});
