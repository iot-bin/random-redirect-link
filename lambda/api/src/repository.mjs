import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { TABLE_NAME } from "./config.mjs";
import { ddb } from "./dynamodb.mjs";

// Redirect lookups are the hot path. Eventually consistent reads cost half as much;
// a link edited in the console becomes visible to visitors within about a second.
export async function getLinkByPath(path) {
  const response = await ddb.send(new GetCommand({
    TableName: TABLE_NAME,
    Key: { path }
  }));

  return response.Item;
}
