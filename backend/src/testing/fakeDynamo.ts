type Item = Record<string, unknown>;
type Key = { PK: string; SK: string };
type Expression = {
  ConditionExpression?: string;
  ExpressionAttributeNames?: Record<string, string>;
  ExpressionAttributeValues?: Record<string, unknown>;
};

export class ConditionalCheckFailed extends Error {
  override readonly name = "ConditionalCheckFailedException";
}

export class TransactionCanceled extends Error {
  override readonly name = "TransactionCanceledException";
  constructor(readonly CancellationReasons: { Code: string }[]) {
    super("Transaction cancelled");
  }
}

const id = ({ PK, SK }: Key) => `${PK}|${SK}`;

function resolve(token: string, names: Record<string, string> = {}): string {
  return names[token] ?? token;
}

function check(item: Item | undefined, expression: Expression): boolean {
  const text = expression.ConditionExpression;
  if (!text) return true;
  const names = expression.ExpressionAttributeNames;
  const values = expression.ExpressionAttributeValues ?? {};
  return text.split(/\s+AND\s+/).every(raw => {
    const atom = raw.trim().replace(/^\((.*)\)$/, "$1");
    const exists = atom.match(/^attribute_(not_)?exists\((.+)\)$/);
    if (exists) {
      const present = item !== undefined && item[resolve(exists[2]!, names)] !== undefined;
      return exists[1] ? !present : present;
    }
    const compare = atom.match(/^(\S+)\s*(=|>=|<)\s*(:\w+)$/);
    if (!compare) throw new Error(`fake dynamo cannot read condition: ${atom}`);
    if (!item) return false;
    const left = item[resolve(compare[1]!, names)] as number | string;
    const right = values[compare[3]!] as number | string;
    if (left === undefined) return false;
    if (compare[2] === "=") return left === right;
    if (compare[2] === ">=") return left >= right;
    return left < right;
  });
}

function update(item: Item, expression: string, values: Record<string, unknown>): Item {
  const next = { ...item };
  const [set = "", remove = ""] = expression.replace(/^SET\s+/, "").split(/\s+REMOVE\s+/);
  for (const part of set
    .split(",")
    .map(text => text.trim())
    .filter(Boolean)) {
    const arithmetic = part.match(/^(\w+)\s*=\s*(\w+)\s*([+-])\s*(:\w+)$/);
    if (arithmetic) {
      const base = Number(next[arithmetic[2]!] ?? 0);
      const delta = Number(values[arithmetic[4]!]);
      next[arithmetic[1]!] = arithmetic[3] === "+" ? base + delta : base - delta;
      continue;
    }
    const assign = part.match(/^(\w+)\s*=\s*(:\w+)$/);
    if (!assign) throw new Error(`fake dynamo cannot read update: ${part}`);
    next[assign[1]!] = values[assign[2]!];
  }
  for (const name of remove
    .split(",")
    .map(text => text.trim())
    .filter(Boolean))
    delete next[name];
  return next;
}

export class FakeTable {
  readonly items = new Map<string, Item>();
  beforeSend: ((command: string) => void) | null = null;

  constructor(private readonly pause: () => Promise<void> = () => new Promise(done => setTimeout(done, 0))) {}

  get(key: Key): Item | undefined {
    return this.items.get(id(key));
  }

  set(item: Item & Key) {
    this.items.set(id(item), structuredClone(item));
  }

  async send(command: { constructor: { name: string }; input: Record<string, unknown> }): Promise<unknown> {
    await this.pause();
    this.beforeSend?.(command.constructor.name);
    const input = command.input as Record<string, unknown> & Expression;
    switch (command.constructor.name) {
      case "GetCommand": {
        const found = this.get(input.Key as Key);
        return { Item: found && structuredClone(found) };
      }
      case "PutCommand":
        this.apply([{ Put: input }]);
        return {};
      case "DeleteCommand":
        this.apply([{ Delete: input }]);
        return {};
      case "UpdateCommand":
        this.apply([{ Update: input }]);
        return {};
      case "QueryCommand": {
        const values = input.ExpressionAttributeValues as Record<string, string>;
        const rows = [...this.items.values()]
          .filter(item => item.PK === values[":pk"] && String(item.SK).startsWith(values[":sk"] ?? ""))
          .sort((a, b) => String(a.SK).localeCompare(String(b.SK)));
        if (input.ScanIndexForward === false) rows.reverse();
        const limited = typeof input.Limit === "number" ? rows.slice(0, input.Limit) : rows;
        return { Items: limited.map(row => structuredClone(row)) };
      }
      case "TransactWriteCommand":
        this.apply(input.TransactItems as Record<string, Item & Expression>[], true);
        return {};
      default:
        throw new Error(`fake dynamo does not know ${command.constructor.name}`);
    }
  }

  private apply(operations: Record<string, Item & Expression>[], transaction = false) {
    const failed = operations.map(operation => {
      const [kind, body] = Object.entries(operation)[0]!;
      const key = (kind === "Put" ? body.Item : body.Key) as Key;
      return !check(this.get(key), body);
    });
    if (failed.some(Boolean)) {
      if (transaction)
        throw new TransactionCanceled(failed.map(bad => ({ Code: bad ? "ConditionalCheckFailed" : "None" })));
      throw new ConditionalCheckFailed("The conditional request failed");
    }
    for (const operation of operations) {
      const [kind, body] = Object.entries(operation)[0]!;
      if (kind === "Put") this.set(body.Item as Item & Key);
      if (kind === "Delete") this.items.delete(id(body.Key as Key));
      if (kind === "Update") {
        const key = body.Key as Key;
        const values = (body.ExpressionAttributeValues ?? {}) as Record<string, unknown>;
        this.set(update(this.get(key) ?? { ...key }, body.UpdateExpression as string, values) as Item & Key);
      }
    }
  }
}

export const fakeTable = new FakeTable();

export function fakeDocumentModule() {
  const command = (name: string) => {
    const Command = class {
      constructor(readonly input: Record<string, unknown>) {}
    };
    Object.defineProperty(Command, "name", { value: name });
    return Command;
  };
  return {
    DynamoDBDocumentClient: { from: () => ({ send: (request: never) => fakeTable.send(request) }) },
    GetCommand: command("GetCommand"),
    PutCommand: command("PutCommand"),
    DeleteCommand: command("DeleteCommand"),
    UpdateCommand: command("UpdateCommand"),
    QueryCommand: command("QueryCommand"),
    TransactWriteCommand: command("TransactWriteCommand"),
  };
}
