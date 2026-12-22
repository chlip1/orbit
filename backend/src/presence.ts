import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DeleteCommand, DynamoDBDocumentClient, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";

/**
 * Kto siedzi przy stole: klient co kilka sekund melduje się przy odczycie gry, przy wyjściu się wypisuje.
 * Kto nie meldował się 15 s, wypada z listy.
 */

const PK = "GROUP#main";
const FRESH_MS = 15_000;
const client = DynamoDBDocumentClient.from(new DynamoDBClient({}), {
  marshallOptions: { removeUndefinedValues: true },
});

export const GAMES = new Set(["casino", "race", "rocket", "blackjack", "wheel"]);

const key = (scope: string, game: string, memberId: string) => ({ PK, SK: `PRES#${scope}#${game}#${memberId}` });

export class Presence {
  constructor(private readonly table: string) {}

  async touch(scope: string, game: string, memberId: string): Promise<void> {
    await client.send(
      new PutCommand({
        TableName: this.table,
        Item: { ...key(scope, game, memberId), kind: "PRES", memberId, at: Date.now() },
      }),
    );
  }

  async leave(scope: string, game: string, memberId: string): Promise<void> {
    await client.send(new DeleteCommand({ TableName: this.table, Key: key(scope, game, memberId) }));
  }

  async list(scope: string, game: string, allowed: string[]): Promise<string[]> {
    const page = await client.send(
      new QueryCommand({
        TableName: this.table,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
        ExpressionAttributeValues: { ":pk": PK, ":sk": `PRES#${scope}#${game}#` },
      }),
    );
    const since = Date.now() - FRESH_MS;
    const members = new Set(allowed);
    return ((page.Items ?? []) as { memberId: string; at: number }[])
      .filter(item => item.at >= since && members.has(item.memberId))
      .sort((a, b) => a.at - b.at)
      .map(item => item.memberId);
  }
}
