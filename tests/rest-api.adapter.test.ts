import { beforeEach, describe, expect, it, vi } from "vitest";
import { RestApiAdapter } from "../src/adapters/rest-api.adapter.js";

const BASE = "http://workmanksc.local";
const USER = "admin";
const PASS = "abcd 1234 efgh 5678 ijkl 9012";

function mockFetch(status: number, body: unknown, ok = status >= 200 && status < 300) {
  return vi.fn().mockResolvedValue({
    ok,
    status,
    json: async () => body,
  });
}

describe("RestApiAdapter", () => {
  let adapter: RestApiAdapter;

  beforeEach(() => {
    adapter = new RestApiAdapter(BASE, USER, PASS);
    vi.restoreAllMocks();
  });

  it("sends Basic Auth header derived from user and app password", async () => {
    const fetch = mockFetch(200, { id: 1 });
    vi.stubGlobal("fetch", fetch);

    await adapter.post("/wp-json/wp/v2/posts", { title: "Hello" });

    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/wp-json/wp/v2/posts`);
    const expected = "Basic " + Buffer.from(`${USER}:${PASS}`).toString("base64");
    expect((init.headers as Record<string, string>)["Authorization"]).toBe(expected);
  });

  it("returns ok:true with data on 200", async () => {
    vi.stubGlobal("fetch", mockFetch(200, { id: 42, status: "draft" }));

    const result = await adapter.post("/wp-json/wp/v2/posts", {});

    expect(result.ok).toBe(true);
    expect(result.status).toBe(200);
    expect((result.data as { id: number }).id).toBe(42);
  });

  it("returns ok:false with status 401 on unauthorized", async () => {
    vi.stubGlobal("fetch", mockFetch(401, { message: "Invalid credentials" }, false));

    const result = await adapter.get("/wp-json/wp/v2/posts/1");

    expect(result.ok).toBe(false);
    expect(result.status).toBe(401);
    expect(result.error).toBe("Invalid credentials");
  });

  it("returns ok:false with status 404 on not found", async () => {
    vi.stubGlobal("fetch", mockFetch(404, { message: "Post not found." }, false));

    const result = await adapter.delete("/wp-json/wp/v2/posts/9999");

    expect(result.ok).toBe(false);
    expect(result.status).toBe(404);
  });

  it("returns timeout error when fetch rejects with AbortError", async () => {
    const abortError = new Error("The operation was aborted.");
    abortError.name = "AbortError";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(abortError));

    const result = await adapter.post("/wp-json/wp/v2/posts", {});

    expect(result.ok).toBe(false);
    expect(result.error).toBe("REST API request timed out after 15s");
  });
});
