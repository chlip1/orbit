import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("../../infra/spa-router.js", import.meta.url), "utf8");
const router = new Function(`${source}\nreturn handler;`)() as (event: { request: { uri: string } }) => {
  uri?: string;
  statusCode?: number;
  headers?: Record<string, { value: string }>;
};

const route = (uri: string) => router({ request: { uri } });

describe("spa router", () => {
  it("serves the ledger shell for app routes", () => {
    expect(route("/").uri).toBe("/index.html");
    expect(route("/g/all").uri).toBe("/index.html");
  });

  it("serves the journal shell under /dzien/", () => {
    expect(route("/dzien/").uri).toBe("/dzien/index.html");
    expect(route("/dzien/nawyki").uri).toBe("/dzien/index.html");
  });

  it("redirects /dzien to /dzien/", () => {
    const response = route("/dzien");
    expect(response.statusCode).toBe(301);
    expect(response.headers?.location?.value).toBe("/dzien/");
  });

  it("leaves files alone", () => {
    expect(route("/dzien/assets/app-1.js").uri).toBe("/dzien/assets/app-1.js");
    expect(route("/dzien/sw.js").uri).toBe("/dzien/sw.js");
    expect(route("/manifest.webmanifest").uri).toBe("/manifest.webmanifest");
  });

  it("does not treat look-alike paths as the journal", () => {
    expect(route("/dzienniczek").uri).toBe("/index.html");
  });
});
