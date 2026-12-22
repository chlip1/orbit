import {
  ApiGatewayManagementApiClient,
  GoneException,
  PostToConnectionCommand,
} from "@aws-sdk/client-apigatewaymanagementapi";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { InvokeCommand, LambdaClient } from "@aws-sdk/client-lambda";

/**
 * Gry na żywo: połączenia WebSocket, obecność przy stole i zegar serwera.
 *
 * - Każde połączenie siedzi w jednym „pokoju” (grupa + gra). Kto ma otwarte połączenie w pokoju, jest przy stole.
 *   Zamknięcie apki albo schowanie jej do tła zrywa połączenie, więc znika też z listy.
 * - Po każdej zmianie stołu serwer wysyła wszystkim w pokoju „changed”; apka od razu pobiera świeży stan.
 * - Terminy (koniec odliczania, wybuch rakiety, koniec tury w blackjacku) pilnuje sam serwer:
 *   Lambda wywołuje samą siebie asynchronicznie, czeka do terminu i robi krok gry, nawet gdy nikt nie pyta.
 */

const PK = "GROUP#main";
/** Połączenie bez pinga dłużej niż tyle uznajemy za martwe (apka pinguje co 25 s). */
const ALIVE_MS = 70_000;
const DAY_S = 24 * 3600;

const db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } });
const lambda = new LambdaClient({});

const roomPrefix = (scope: string, game: string) => `WS#${scope}#${game}#`;
const connKey = (connectionId: string) => ({ PK, SK: `WSC#${connectionId}` });

type Conn = { connectionId: string; memberId: string; room?: string | null; at: number };

export class Realtime {
  private readonly api: ApiGatewayManagementApiClient | null;

  constructor(
    private readonly table: string,
    endpoint: string,
  ) {
    this.api = endpoint ? new ApiGatewayManagementApiClient({ endpoint }) : null;
  }

  async connect(connectionId: string, memberId: string): Promise<void> {
    const at = Date.now();
    await db.send(
      new PutCommand({
        TableName: this.table,
        Item: {
          ...connKey(connectionId),
          kind: "WSC",
          connectionId,
          memberId,
          room: null,
          at,
          expiresAt: Math.floor(at / 1000) + DAY_S,
        },
      }),
    );
  }

  async connection(connectionId: string): Promise<Conn | null> {
    const found = await db.send(new GetCommand({ TableName: this.table, Key: connKey(connectionId) }));
    return (found.Item as Conn | undefined) ?? null;
  }

  /** Wejście do pokoju (z wyjściem z poprzedniego). Zwraca pokój, który opuściło połączenie. */
  async join(conn: Conn, scope: string, game: string): Promise<string | null> {
    const previous = conn.room ?? null;
    const room = `${scope}#${game}`;
    if (previous && previous !== room)
      await db.send(
        new DeleteCommand({ TableName: this.table, Key: { PK, SK: `WS#${previous}#${conn.connectionId}` } }),
      );
    const at = Date.now();
    const expiresAt = Math.floor(at / 1000) + DAY_S;
    await db.send(
      new PutCommand({
        TableName: this.table,
        Item: {
          PK,
          SK: `${roomPrefix(scope, game)}${conn.connectionId}`,
          kind: "WS",
          connectionId: conn.connectionId,
          memberId: conn.memberId,
          at,
          expiresAt,
        },
      }),
    );
    await db.send(
      new PutCommand({
        TableName: this.table,
        Item: {
          ...connKey(conn.connectionId),
          kind: "WSC",
          connectionId: conn.connectionId,
          memberId: conn.memberId,
          room,
          at,
          expiresAt,
        },
      }),
    );
    return previous && previous !== room ? previous : null;
  }

  /** Wyjście z pokoju albo rozłączenie. Zwraca opuszczony pokój („scope#game”). */
  async leave(connectionId: string, disconnect: boolean): Promise<string | null> {
    const conn = await this.connection(connectionId);
    if (!conn) return null;
    const room = conn.room ?? null;
    if (room)
      await db.send(new DeleteCommand({ TableName: this.table, Key: { PK, SK: `WS#${room}#${connectionId}` } }));
    if (disconnect) await db.send(new DeleteCommand({ TableName: this.table, Key: connKey(connectionId) }));
    else
      await db.send(
        new PutCommand({
          TableName: this.table,
          Item: { ...conn, ...connKey(connectionId), kind: "WSC", room: null, at: Date.now() },
        }),
      );
    return room;
  }

  private async members(
    scope: string,
    game: string,
  ): Promise<{ connectionId: string; memberId: string; at: number; SK: string }[]> {
    const page = await db.send(
      new QueryCommand({
        TableName: this.table,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :sk)",
        ExpressionAttributeValues: { ":pk": PK, ":sk": roomPrefix(scope, game) },
      }),
    );
    return (page.Items ?? []) as { connectionId: string; memberId: string; at: number; SK: string }[];
  }

  /** Kto jest przy stole przez połączenie na żywo. */
  async present(scope: string, game: string): Promise<string[]> {
    const since = Date.now() - ALIVE_MS;
    return [...new Set((await this.members(scope, game)).filter(row => row.at >= since).map(row => row.memberId))];
  }

  /** „Stół się zmienił” do wszystkich w pokoju; martwe połączenia sprzątamy przy okazji. */
  async broadcast(scope: string, game: string, extra: object = {}): Promise<void> {
    if (!this.api) return;
    const rows = await this.members(scope, game);
    const data = new TextEncoder().encode(JSON.stringify({ ...extra, type: "changed", scope, game, at: Date.now() }));
    await Promise.all(
      rows.map(async row => {
        try {
          await this.api!.send(new PostToConnectionCommand({ ConnectionId: row.connectionId, Data: data }));
        } catch (error) {
          if (error instanceof GoneException || (error as { name?: string }).name === "GoneException") {
            await db.send(new DeleteCommand({ TableName: this.table, Key: { PK, SK: row.SK } })).catch(() => {});
            await db.send(new DeleteCommand({ TableName: this.table, Key: connKey(row.connectionId) })).catch(() => {});
          }
        }
      }),
    );
  }

  async send(connectionId: string, body: unknown): Promise<void> {
    if (!this.api) return;
    await this.api
      .send(
        new PostToConnectionCommand({
          ConnectionId: connectionId,
          Data: new TextEncoder().encode(JSON.stringify(body)),
        }),
      )
      .catch(() => {});
  }

  /**
   * Budzik: serwer sam zrobi krok gry o czasie „at”. Ten sam termin planujemy tylko raz
   * (zapis warunkowy), żeby każde zapytanie nie odpalało kolejnej Lambdy.
   */
  async schedule(scope: string, game: string, at: number | null): Promise<void> {
    if (!at || !process.env.AWS_LAMBDA_FUNCTION_NAME) return;
    const fresh = await db
      .send(
        new PutCommand({
          TableName: this.table,
          Item: {
            PK,
            SK: `TIMER#${scope}#${game}`,
            kind: "TIMER",
            at,
            expiresAt: Math.floor(Date.now() / 1000) + DAY_S,
          },
          ConditionExpression: "attribute_not_exists(SK) OR #at <> :at",
          ExpressionAttributeNames: { "#at": "at" },
          ExpressionAttributeValues: { ":at": at },
        }),
      )
      .then(() => true)
      .catch(() => false);
    if (fresh) await this.wake(scope, game, at);
  }

  async wake(scope: string, game: string, at: number): Promise<void> {
    await lambda.send(
      new InvokeCommand({
        FunctionName: process.env.AWS_LAMBDA_FUNCTION_NAME,
        InvocationType: "Event",
        Payload: new TextEncoder().encode(JSON.stringify({ timer: { scope, game, at } })),
      }),
    );
  }
}
