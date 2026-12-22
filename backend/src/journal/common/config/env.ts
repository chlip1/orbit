function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

function optional(name: string, fallback: string): string {
  const value = process.env[name];
  return value && value.length > 0 ? value : fallback;
}

export interface Env {
  tableName: string;
  basePath: string;
}

let cached: Env | undefined;

export function env(): Env {
  if (!cached) {
    cached = {
      tableName: required("TABLE_NAME"),
      basePath: optional("API_BASE_PATH", "/v1"),
    };
  }
  return cached;
}
