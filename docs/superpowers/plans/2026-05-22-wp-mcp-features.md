# WordPress MCP Feature Expansion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add REST API content CRUD (posts/products), plugin activation/deactivation, and fix a WP-CLI guard vulnerability to local-wp-mcp.

**Architecture:** A new `RestApiAdapter` uses Node's built-in `fetch` with Basic Auth (Application Password) to call the WP REST API for content operations. Plugin management goes through the existing `WpCliAdapter` with two new allowlist entries. The command guard is patched to fix a vulnerability where `wc product delete` passed the allowlist.

**Tech Stack:** TypeScript, `@modelcontextprotocol/sdk`, `zod`, Node `fetch` (built-in, no new deps), `vitest`

---

## File Map

**New files:**
- `src/adapters/rest-api.adapter.ts` — HTTP client with Basic Auth, 15s timeout, typed results
- `src/tools/rest-helpers.ts` — shared `missingCredentialsResponse()` + `mapRestError()` used by all 6 REST tools
- `src/tools/create-post.tool.ts`
- `src/tools/update-post.tool.ts`
- `src/tools/delete-post.tool.ts`
- `src/tools/create-product.tool.ts`
- `src/tools/update-product.tool.ts`
- `src/tools/delete-product.tool.ts`
- `src/tools/activate-plugin.tool.ts`
- `src/tools/deactivate-plugin.tool.ts`
- `tests/rest-api.adapter.test.ts`

**Modified files:**
- `src/guards/command.guard.ts` — fix `wc product` vulnerability + add `plugin activate/deactivate`
- `src/config.ts` — add `rest: { url, user, appPassword }`
- `src/index.ts` — instantiate `RestApiAdapter`, import + register 8 new tools
- `tests/command.guard.test.ts` — add guard fix test cases

---

## Task 1: Fix command.guard.ts (TDD)

**Files:**
- Modify: `src/guards/command.guard.ts`
- Modify: `tests/command.guard.test.ts`

### Problem
`validateWpCliArgs(["wc", "product", "delete", "123"])` currently returns `allowed: true` because the signature is built from only the first 2 args (`"wc product"`), which is in the allowlist. Also `plugin activate` is not yet allowed.

---

- [ ] **Step 1: Add failing tests to `tests/command.guard.test.ts`**

Add a new `describe` block after the existing ones:

```typescript
describe("guard fix: wc product and plugin management", () => {
  it("allows wc product list", () => {
    expect(validateWpCliArgs(["wc", "product", "list"]).allowed).toBe(true);
    expect(validateWpCliArgs(["wc", "product", "list", "--format=json"]).allowed).toBe(true);
  });

  it("blocks wc product delete and wc product update", () => {
    expect(validateWpCliArgs(["wc", "product", "delete", "123"]).allowed).toBe(false);
    expect(validateWpCliArgs(["wc", "product", "update", "123"]).allowed).toBe(false);
    expect(validateWpCliArgs(["wc", "product"]).allowed).toBe(false);
  });

  it("allows plugin activate and deactivate", () => {
    expect(validateWpCliArgs(["plugin", "activate", "contact-form-7"]).allowed).toBe(true);
    expect(validateWpCliArgs(["plugin", "deactivate", "contact-form-7"]).allowed).toBe(true);
  });

  it("blocks other plugin subcommands", () => {
    expect(validateWpCliArgs(["plugin", "install", "something"]).allowed).toBe(false);
    expect(validateWpCliArgs(["plugin", "delete", "something"]).allowed).toBe(false);
    expect(validateWpCliArgs(["plugin", "update", "something"]).allowed).toBe(false);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
pnpm test tests/command.guard.test.ts
```

Expected: the new `describe` block has failures — `wc product delete` currently returns `allowed: true`, `plugin activate` returns `allowed: false`.

- [ ] **Step 3: Rewrite `src/guards/command.guard.ts`**

Replace the entire file content:

```typescript
export interface CommandValidation {
  allowed: boolean;
  reason?: string;
}

const allowedCommands = new Set([
  "plugin list",
  "plugin activate",
  "plugin deactivate",
  "theme list",
  "option get",
  "post list",
  "wc product list",
  "cache flush",
  "rewrite flush",
]);

const blockedRoots = new Set([
  "db",
  "eval",
  "eval-file",
  "media",
  "package",
  "plugin",
  "search-replace",
  "site",
  "user",
]);

export function validateWpCliArgs(args: string[]): CommandValidation {
  if (args.length < 2) {
    return { allowed: false, reason: "WP-CLI command must include at least two arguments" };
  }

  const [root, subcommand, action] = args;

  // "wc product" requires a 3rd arg to identify the subcommand (list vs delete etc.)
  const signature =
    root === "wc" && subcommand === "product"
      ? `wc product ${action ?? ""}`.trim()
      : `${root} ${subcommand}`;

  if (allowedCommands.has(signature)) {
    return { allowed: true };
  }

  if (root && blockedRoots.has(root)) {
    return { allowed: false, reason: `Command '${signature}' is not in the MVP allowlist` };
  }

  return { allowed: false, reason: `Command '${signature}' is not allowed` };
}
```

- [ ] **Step 4: Run all tests**

```bash
pnpm test
```

Expected output: `Tests  15 passed (15)` — all 12 existing + 3 new `describe` cases pass.

- [ ] **Step 5: Commit**

```bash
git init && git add src/guards/command.guard.ts tests/command.guard.test.ts
git commit -m "fix(guard): block wc product delete, allow plugin activate/deactivate"
```

(If repo already has git, skip `git init`.)

---

## Task 2: RestApiAdapter (TDD)

**Files:**
- Create: `src/adapters/rest-api.adapter.ts`
- Create: `tests/rest-api.adapter.test.ts`

---

- [ ] **Step 1: Write failing test `tests/rest-api.adapter.test.ts`**

```typescript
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
```

- [ ] **Step 2: Run test to verify it fails (file not found)**

```bash
pnpm test tests/rest-api.adapter.test.ts
```

Expected: error — `Cannot find module '../src/adapters/rest-api.adapter.js'`

- [ ] **Step 3: Create `src/adapters/rest-api.adapter.ts`**

```typescript
export interface RestApiResult<T = unknown> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

export class RestApiAdapter {
  private readonly headers: Record<string, string>;

  constructor(
    private readonly baseUrl: string,
    user: string,
    appPassword: string,
  ) {
    const token = Buffer.from(`${user}:${appPassword}`).toString("base64");
    this.headers = {
      Authorization: `Basic ${token}`,
      "Content-Type": "application/json",
    };
  }

  async get<T = unknown>(path: string): Promise<RestApiResult<T>> {
    return this.request<T>("GET", path);
  }

  async post<T = unknown>(path: string, body: unknown): Promise<RestApiResult<T>> {
    return this.request<T>("POST", path, body);
  }

  async put<T = unknown>(path: string, body: unknown): Promise<RestApiResult<T>> {
    return this.request<T>("PUT", path, body);
  }

  async delete<T = unknown>(path: string): Promise<RestApiResult<T>> {
    return this.request<T>("DELETE", path);
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<RestApiResult<T>> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);

    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: this.headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const message = (data as { message?: string } | null)?.message ?? `HTTP ${response.status}`;
        return { ok: false, status: response.status, error: message };
      }

      return { ok: true, status: response.status, data: data as T };
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        return { ok: false, status: 0, error: "REST API request timed out after 15s" };
      }
      const message = error instanceof Error ? error.message : String(error);
      return { ok: false, status: 0, error: message };
    } finally {
      clearTimeout(timeout);
    }
  }
}
```

- [ ] **Step 4: Run tests**

```bash
pnpm test
```

Expected: `Tests  20 passed (20)`

- [ ] **Step 5: Commit**

```bash
git add src/adapters/rest-api.adapter.ts tests/rest-api.adapter.test.ts
git commit -m "feat(adapter): add RestApiAdapter with Basic Auth and 15s timeout"
```

---

## Task 3: Config + wiring in index.ts

**Files:**
- Modify: `src/config.ts`
- Modify: `src/index.ts`

---

- [ ] **Step 1: Add REST config to `src/config.ts`**

After the existing `localRuntime` line, add the three env var reads and `rest` object inside `config`:

```typescript
// Add near the top with the other const declarations:
const wpRestUrl = process.env.WP_REST_URL ?? "http://workmanksc.local";
const wpRestUser = process.env.WP_REST_USER ?? null;
const wpRestAppPassword = process.env.WP_REST_APP_PASSWORD ?? null;
```

Then inside the `config` object (after `limits`):

```typescript
  rest: {
    url: wpRestUrl,
    user: wpRestUser,
    appPassword: wpRestAppPassword,
  },
```

The full `config` export should look like:

```typescript
export const config = {
  projectRoot,
  wpRoot,
  wpConfigPath: join(wpRoot, "wp-config.php"),
  wpContentPath,
  themesPath: join(wpContentPath, "themes"),
  pluginsPath: join(wpContentPath, "plugins"),
  uploadsPath: join(wpContentPath, "uploads"),
  childThemePath,
  logsPath: join(projectRoot, "logs"),
  backupRoot: join(projectRoot, ".mcp-backups"),
  localRuntime,
  rest: {
    url: wpRestUrl,
    user: wpRestUser,
    appPassword: wpRestAppPassword,
  },
  server: {
    name: "local-wp-mcp",
    version: "0.1.0",
  },
  limits: {
    maxReadBytes: 80_000,
    maxSearchResults: 80,
  },
} as const;
```

- [ ] **Step 2: Add RestApiAdapter import and instantiation to `src/index.ts`**

Add import at the top with the other adapter imports:

```typescript
import { RestApiAdapter } from "./adapters/rest-api.adapter.js";
```

Add after the `localWp` instantiation inside `main()`:

```typescript
  const restApi =
    config.rest.user && config.rest.appPassword
      ? new RestApiAdapter(config.rest.url, config.rest.user, config.rest.appPassword)
      : null;

  if (!restApi) {
    logger.warn("WP_REST_USER or WP_REST_APP_PASSWORD not set — REST API tools will return errors");
  }
```

- [ ] **Step 3: Type-check**

```bash
pnpm typecheck
```

Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/config.ts src/index.ts
git commit -m "feat(config): add REST API credentials config from env vars"
```

---

## Task 4: Shared REST helpers + Post CRUD tools

**Files:**
- Create: `src/tools/rest-helpers.ts`
- Create: `src/tools/create-post.tool.ts`
- Create: `src/tools/update-post.tool.ts`
- Create: `src/tools/delete-post.tool.ts`
- Modify: `src/index.ts`

---

- [ ] **Step 1: Create `src/tools/rest-helpers.ts`**

```typescript
import type { RestApiResult } from "../adapters/rest-api.adapter.js";
import { textResponse } from "./tool-response.js";

export function missingCredentialsResponse() {
  return textResponse(
    {
      error:
        "REST API not configured — set WP_REST_USER and WP_REST_APP_PASSWORD in the MCP server env",
    },
    true,
  );
}

export function mapRestError(result: RestApiResult): string {
  if (result.status === 401) return "Invalid credentials — check WP_REST_APP_PASSWORD";
  if (result.status === 403) return "Permission denied — check Application Password scope";
  if (result.status === 404) return "Resource not found";
  if (result.error) return result.error;
  return `HTTP ${result.status}`;
}
```

- [ ] **Step 2: Create `src/tools/create-post.tool.ts`**

```typescript
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { RestApiAdapter } from "../adapters/rest-api.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";
import { mapRestError, missingCredentialsResponse } from "./rest-helpers.js";

const inputSchema = {
  title: z.string().min(1).describe("Post title"),
  content: z.string().optional().default("").describe("Post body, HTML allowed"),
  status: z
    .enum(["draft", "publish", "private"])
    .optional()
    .default("draft")
    .describe("Post status"),
  post_type: z
    .enum(["post", "page"])
    .optional()
    .default("post")
    .describe("post or page"),
};

interface WpPost {
  id: number;
  link: string;
  status: string;
  title: { rendered: string };
}

export function registerCreatePostTool(server: McpServer, restApi: RestApiAdapter | null): void {
  server.registerTool(
    "create_post",
    {
      title: "Create WordPress post or page",
      description: "Create a new post or page via the WordPress REST API. Defaults to draft status.",
      inputSchema,
    },
    async ({ title, content, status, post_type }) => {
      if (!restApi) return missingCredentialsResponse();
      try {
        const endpoint =
          post_type === "page" ? "/wp-json/wp/v2/pages" : "/wp-json/wp/v2/posts";
        const result = await restApi.post<WpPost>(endpoint, { title, content, status });
        if (!result.ok) return textResponse({ error: mapRestError(result) }, true);
        return textResponse({
          id: result.data!.id,
          link: result.data!.link,
          status: result.data!.status,
          title: result.data!.title.rendered,
        });
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
```

- [ ] **Step 3: Create `src/tools/update-post.tool.ts`**

```typescript
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { RestApiAdapter } from "../adapters/rest-api.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";
import { mapRestError, missingCredentialsResponse } from "./rest-helpers.js";

const inputSchema = {
  id: z.number().int().positive().describe("Post or page ID"),
  title: z.string().min(1).optional().describe("New title"),
  content: z.string().optional().describe("New body content, HTML allowed"),
  status: z.enum(["draft", "publish", "private"]).optional().describe("New status"),
};

interface WpPost {
  id: number;
  link: string;
  status: string;
  title: { rendered: string };
}

export function registerUpdatePostTool(server: McpServer, restApi: RestApiAdapter | null): void {
  server.registerTool(
    "update_post",
    {
      title: "Update WordPress post or page",
      description: "Update title, content, or status of a post or page by ID.",
      inputSchema,
    },
    async ({ id, title, content, status }) => {
      if (!restApi) return missingCredentialsResponse();
      try {
        const body: Record<string, unknown> = {};
        if (title !== undefined) body.title = title;
        if (content !== undefined) body.content = content;
        if (status !== undefined) body.status = status;

        const result = await restApi.post<WpPost>(`/wp-json/wp/v2/posts/${id}`, body);
        if (!result.ok) return textResponse({ error: mapRestError(result) }, true);
        return textResponse({
          id: result.data!.id,
          link: result.data!.link,
          status: result.data!.status,
          title: result.data!.title.rendered,
        });
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
```

- [ ] **Step 4: Create `src/tools/delete-post.tool.ts`**

```typescript
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { RestApiAdapter } from "../adapters/rest-api.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";
import { mapRestError, missingCredentialsResponse } from "./rest-helpers.js";

const inputSchema = {
  id: z.number().int().positive().describe("Post or page ID"),
  force: z
    .boolean()
    .optional()
    .default(false)
    .describe("true = permanent delete, false (default) = move to Trash"),
  dryRun: z
    .boolean()
    .optional()
    .default(false)
    .describe("true = preview action without deleting"),
};

interface WpPost {
  id: number;
  status: string;
  title: { rendered: string };
}

export function registerDeletePostTool(server: McpServer, restApi: RestApiAdapter | null): void {
  server.registerTool(
    "delete_post",
    {
      title: "Delete WordPress post or page",
      description:
        "Move a post to Trash (default) or permanently delete it. Use dryRun:true to preview.",
      inputSchema,
    },
    async ({ id, force, dryRun }) => {
      if (!restApi) return missingCredentialsResponse();
      try {
        if (dryRun) {
          const peek = await restApi.get<WpPost>(`/wp-json/wp/v2/posts/${id}`);
          if (!peek.ok) return textResponse({ error: mapRestError(peek) }, true);
          return textResponse({
            wouldDelete: { id, title: peek.data!.title.rendered },
            action: force ? "permanent" : "trash",
            dryRun: true,
          });
        }

        const result = await restApi.delete<WpPost>(
          `/wp-json/wp/v2/posts/${id}?force=${force}`,
        );
        if (!result.ok) return textResponse({ error: mapRestError(result) }, true);
        return textResponse({
          id: result.data!.id,
          action: force ? "permanently_deleted" : "trashed",
        });
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
```

- [ ] **Step 5: Register the 3 post tools in `src/index.ts`**

Add imports (after the existing tool imports):

```typescript
import { registerCreatePostTool } from "./tools/create-post.tool.js";
import { registerUpdatePostTool } from "./tools/update-post.tool.js";
import { registerDeletePostTool } from "./tools/delete-post.tool.js";
```

Add registrations inside `main()` after `registerListProductsTool`:

```typescript
  registerCreatePostTool(server, restApi);
  registerUpdatePostTool(server, restApi);
  registerDeletePostTool(server, restApi);
```

- [ ] **Step 6: Type-check and test**

```bash
pnpm typecheck && pnpm test
```

Expected: no type errors, `Tests  20 passed (20)`.

- [ ] **Step 7: Commit**

```bash
git add src/tools/rest-helpers.ts src/tools/create-post.tool.ts src/tools/update-post.tool.ts src/tools/delete-post.tool.ts src/index.ts
git commit -m "feat(tools): add create_post, update_post, delete_post via REST API"
```

---

## Task 5: Product CRUD tools

**Files:**
- Create: `src/tools/create-product.tool.ts`
- Create: `src/tools/update-product.tool.ts`
- Create: `src/tools/delete-product.tool.ts`
- Modify: `src/index.ts`

---

- [ ] **Step 1: Create `src/tools/create-product.tool.ts`**

```typescript
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { RestApiAdapter } from "../adapters/rest-api.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";
import { mapRestError, missingCredentialsResponse } from "./rest-helpers.js";

const inputSchema = {
  name: z.string().min(1).describe("Product name"),
  description: z.string().optional().default("").describe("Product description, HTML allowed"),
  regular_price: z.string().optional().default("").describe('Price as string, e.g. "99.00"'),
  status: z
    .enum(["draft", "publish"])
    .optional()
    .default("draft")
    .describe("Product status"),
  type: z
    .enum(["simple", "variable"])
    .optional()
    .default("simple")
    .describe("Product type"),
};

interface WcProduct {
  id: number;
  name: string;
  permalink: string;
  status: string;
}

export function registerCreateProductTool(
  server: McpServer,
  restApi: RestApiAdapter | null,
): void {
  server.registerTool(
    "create_product",
    {
      title: "Create WooCommerce product",
      description: "Create a new WooCommerce product. Defaults to draft status.",
      inputSchema,
    },
    async ({ name, description, regular_price, status, type }) => {
      if (!restApi) return missingCredentialsResponse();
      try {
        const result = await restApi.post<WcProduct>("/wp-json/wc/v3/products", {
          name,
          description,
          regular_price,
          status,
          type,
        });
        if (!result.ok) {
          if (result.status === 404) {
            return textResponse(
              { error: "WooCommerce REST API unavailable — is WooCommerce active?" },
              true,
            );
          }
          return textResponse({ error: mapRestError(result) }, true);
        }
        return textResponse({
          id: result.data!.id,
          name: result.data!.name,
          permalink: result.data!.permalink,
          status: result.data!.status,
        });
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
```

- [ ] **Step 2: Create `src/tools/update-product.tool.ts`**

```typescript
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { RestApiAdapter } from "../adapters/rest-api.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";
import { mapRestError, missingCredentialsResponse } from "./rest-helpers.js";

const inputSchema = {
  id: z.number().int().positive().describe("Product ID"),
  name: z.string().min(1).optional().describe("New product name"),
  description: z.string().optional().describe("New description, HTML allowed"),
  regular_price: z.string().optional().describe('New price as string, e.g. "149.00"'),
  status: z.enum(["draft", "publish"]).optional().describe("New status"),
};

interface WcProduct {
  id: number;
  name: string;
  permalink: string;
  status: string;
}

export function registerUpdateProductTool(
  server: McpServer,
  restApi: RestApiAdapter | null,
): void {
  server.registerTool(
    "update_product",
    {
      title: "Update WooCommerce product",
      description: "Update name, description, price, or status of a WooCommerce product by ID.",
      inputSchema,
    },
    async ({ id, name, description, regular_price, status }) => {
      if (!restApi) return missingCredentialsResponse();
      try {
        const body: Record<string, unknown> = {};
        if (name !== undefined) body.name = name;
        if (description !== undefined) body.description = description;
        if (regular_price !== undefined) body.regular_price = regular_price;
        if (status !== undefined) body.status = status;

        const result = await restApi.put<WcProduct>(`/wp-json/wc/v3/products/${id}`, body);
        if (!result.ok) return textResponse({ error: mapRestError(result) }, true);
        return textResponse({
          id: result.data!.id,
          name: result.data!.name,
          permalink: result.data!.permalink,
          status: result.data!.status,
        });
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
```

- [ ] **Step 3: Create `src/tools/delete-product.tool.ts`**

```typescript
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { RestApiAdapter } from "../adapters/rest-api.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";
import { mapRestError, missingCredentialsResponse } from "./rest-helpers.js";

const inputSchema = {
  id: z.number().int().positive().describe("Product ID"),
  force: z
    .boolean()
    .optional()
    .default(false)
    .describe("true = permanent delete, false (default) = move to Trash"),
  dryRun: z
    .boolean()
    .optional()
    .default(false)
    .describe("true = preview action without deleting"),
};

interface WcProduct {
  id: number;
  name: string;
}

export function registerDeleteProductTool(
  server: McpServer,
  restApi: RestApiAdapter | null,
): void {
  server.registerTool(
    "delete_product",
    {
      title: "Delete WooCommerce product",
      description:
        "Move a product to Trash (default) or permanently delete it. Use dryRun:true to preview.",
      inputSchema,
    },
    async ({ id, force, dryRun }) => {
      if (!restApi) return missingCredentialsResponse();
      try {
        if (dryRun) {
          const peek = await restApi.get<WcProduct>(`/wp-json/wc/v3/products/${id}`);
          if (!peek.ok) return textResponse({ error: mapRestError(peek) }, true);
          return textResponse({
            wouldDelete: { id, name: peek.data!.name },
            action: force ? "permanent" : "trash",
            dryRun: true,
          });
        }

        const result = await restApi.delete<WcProduct>(
          `/wp-json/wc/v3/products/${id}?force=${force}`,
        );
        if (!result.ok) return textResponse({ error: mapRestError(result) }, true);
        return textResponse({
          id: result.data!.id,
          action: force ? "permanently_deleted" : "trashed",
        });
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
```

- [ ] **Step 4: Register in `src/index.ts`**

Add imports:

```typescript
import { registerCreateProductTool } from "./tools/create-product.tool.js";
import { registerUpdateProductTool } from "./tools/update-product.tool.js";
import { registerDeleteProductTool } from "./tools/delete-product.tool.js";
```

Add registrations after `registerDeletePostTool`:

```typescript
  registerCreateProductTool(server, restApi);
  registerUpdateProductTool(server, restApi);
  registerDeleteProductTool(server, restApi);
```

- [ ] **Step 5: Type-check and test**

```bash
pnpm typecheck && pnpm test
```

Expected: no errors, `Tests  20 passed (20)`.

- [ ] **Step 6: Commit**

```bash
git add src/tools/create-product.tool.ts src/tools/update-product.tool.ts src/tools/delete-product.tool.ts src/index.ts
git commit -m "feat(tools): add create_product, update_product, delete_product via REST API"
```

---

## Task 6: Plugin management tools + final smoke

**Files:**
- Create: `src/tools/activate-plugin.tool.ts`
- Create: `src/tools/deactivate-plugin.tool.ts`
- Modify: `src/index.ts`

---

- [ ] **Step 1: Create `src/tools/activate-plugin.tool.ts`**

```typescript
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { WpCliAdapter } from "../adapters/wp-cli.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

const PLUGIN_BLOCKLIST = new Set([
  "woocommerce",
  "woocommerce-payments",
  "wordfence",
  "updraftplus",
  "really-simple-ssl",
  "wp-rocket",
  "w3-total-cache",
  "redis-cache",
]);

const inputSchema = {
  slug: z
    .string()
    .min(1)
    .describe('Plugin slug as it appears in wp-content/plugins, e.g. "contact-form-7"'),
};

export function registerActivatePluginTool(server: McpServer, wpcli: WpCliAdapter): void {
  server.registerTool(
    "activate_plugin",
    {
      title: "Activate WordPress plugin",
      description:
        "Activate a plugin by slug via WP-CLI. Critical system plugins are blocklisted.",
      inputSchema,
    },
    async ({ slug }) => {
      try {
        if (PLUGIN_BLOCKLIST.has(slug)) {
          return textResponse(
            {
              error: `Plugin '${slug}' is in the protected blocklist and cannot be managed via MCP`,
              blocklist: [...PLUGIN_BLOCKLIST],
            },
            true,
          );
        }
        const result = await wpcli.run(["plugin", "activate", slug]);
        return textResponse(result, result.exitCode !== 0);
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
```

- [ ] **Step 2: Create `src/tools/deactivate-plugin.tool.ts`**

```typescript
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { WpCliAdapter } from "../adapters/wp-cli.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

const PLUGIN_BLOCKLIST = new Set([
  "woocommerce",
  "woocommerce-payments",
  "wordfence",
  "updraftplus",
  "really-simple-ssl",
  "wp-rocket",
  "w3-total-cache",
  "redis-cache",
]);

const inputSchema = {
  slug: z
    .string()
    .min(1)
    .describe('Plugin slug as it appears in wp-content/plugins, e.g. "contact-form-7"'),
};

export function registerDeactivatePluginTool(server: McpServer, wpcli: WpCliAdapter): void {
  server.registerTool(
    "deactivate_plugin",
    {
      title: "Deactivate WordPress plugin",
      description:
        "Deactivate a plugin by slug via WP-CLI. Critical system plugins are blocklisted.",
      inputSchema,
    },
    async ({ slug }) => {
      try {
        if (PLUGIN_BLOCKLIST.has(slug)) {
          return textResponse(
            {
              error: `Plugin '${slug}' is in the protected blocklist and cannot be managed via MCP`,
              blocklist: [...PLUGIN_BLOCKLIST],
            },
            true,
          );
        }
        const result = await wpcli.run(["plugin", "deactivate", slug]);
        return textResponse(result, result.exitCode !== 0);
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
```

- [ ] **Step 3: Register in `src/index.ts`**

Add imports:

```typescript
import { registerActivatePluginTool } from "./tools/activate-plugin.tool.js";
import { registerDeactivatePluginTool } from "./tools/deactivate-plugin.tool.js";
```

Add registrations after `registerDeleteProductTool`:

```typescript
  registerActivatePluginTool(server, wpcli);
  registerDeactivatePluginTool(server, wpcli);
```

- [ ] **Step 4: Build**

```bash
pnpm build
```

Expected: `dist/` updated, no TypeScript errors.

- [ ] **Step 5: Run all tests**

```bash
pnpm test
```

Expected: `Tests  20 passed (20)`

- [ ] **Step 6: Run all smoke tests**

```bash
pnpm smoke:mcp && pnpm smoke:wp-cli && pnpm smoke:local-write
```

Expected: all three print `"status": "ok"`. The `smoke:mcp` will now report `"toolCount": 30`.

- [ ] **Step 7: Verify tool count**

```bash
node -e "
const { Client } = await import('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = await import('@modelcontextprotocol/sdk/client/stdio.js');
const c = new Client({ name: 'check', version: '0.1.0' }, { capabilities: {} });
await c.connect(new StdioClientTransport({ command: 'node', args: ['dist/index.js'], cwd: process.cwd(), stderr: 'pipe', env: { ...process.env, LOG_LEVEL: 'silent' } }));
const t = await c.listTools();
console.log('Total tools:', t.tools.length);
t.tools.forEach(t => console.log(' -', t.name));
await c.close();
"
```

Expected: `Total tools: 30` with `create_post`, `update_post`, `delete_post`, `create_product`, `update_product`, `delete_product`, `activate_plugin`, `deactivate_plugin` in the list.

- [ ] **Step 8: Commit**

```bash
git add src/tools/activate-plugin.tool.ts src/tools/deactivate-plugin.tool.ts src/index.ts
git commit -m "feat(tools): add activate_plugin and deactivate_plugin with blocklist"
```

---

## Setup instructions after deploy

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "local-wp-mcp": {
      "command": "node",
      "args": ["/Users/khongmanh/Desktop/local-wp-mcp/dist/index.js"],
      "env": {
        "LOCAL_WP_PROJECT_ROOT": "/Users/khongmanh/Local Sites/workmanksc",
        "WP_REST_URL": "http://workmanksc.local",
        "WP_REST_USER": "admin",
        "WP_REST_APP_PASSWORD": "xxxx xxxx xxxx xxxx xxxx xxxx"
      }
    }
  }
}
```

Application Password được tạo tại: **WP Admin → Users → Your Profile → Application Passwords → Add New**.
