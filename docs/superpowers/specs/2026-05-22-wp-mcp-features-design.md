# Design: WordPress MCP Feature Expansion

**Date:** 2026-05-22  
**Scope:** Add REST API content CRUD, plugin activation, and guard fixes to local-wp-mcp  
**Approach:** B — REST API adapter for content, WP-CLI for plugin management

---

## 1. Goals

1. Allow Claude to create, update, and soft-delete WordPress posts, pages, and WooCommerce products via the REST API.
2. Allow Claude to activate and deactivate plugins via WP-CLI, with a hardcoded blocklist protecting critical plugins.
3. Fix a guard vulnerability where `wc product delete` would pass the WP-CLI allowlist.
4. Add no new npm dependencies; use Node's built-in `fetch`.

## 2. Architecture

Three additions to the existing codebase; all existing 22 tools are unchanged.

```
src/
├── adapters/
│   └── rest-api.adapter.ts       ← NEW
├── guards/
│   └── command.guard.ts          ← PATCH (guard fix + 2 new allowlist entries)
├── tools/
│   ├── create-post.tool.ts       ← NEW
│   ├── update-post.tool.ts       ← NEW
│   ├── delete-post.tool.ts       ← NEW
│   ├── create-product.tool.ts    ← NEW
│   ├── update-product.tool.ts    ← NEW
│   ├── delete-product.tool.ts    ← NEW
│   ├── activate-plugin.tool.ts   ← NEW
│   └── deactivate-plugin.tool.ts ← NEW
└── index.ts                      ← register 8 new tools + pass RestApiAdapter
```

**Total tools after:** 30 (was 22)

## 3. RestApiAdapter

File: `src/adapters/rest-api.adapter.ts`

```
constructor(baseUrl: string, user: string, appPassword: string)
```

- Builds `Authorization: Basic base64(user:appPassword)` header.
- All requests use `fetch` with a 15-second timeout via `AbortController`.
- Returns typed `RestApiResult<T>` with `{ ok, status, data?, error? }`.
- If `baseUrl`, `user`, or `appPassword` is empty the constructor throws immediately so `index.ts` can log a clear startup error.

### Configuration

Three optional env vars read in `src/config.ts`:

| Variable | Default | Required for |
|---|---|---|
| `WP_REST_URL` | `http://workmanksc.local` | All REST tools |
| `WP_REST_USER` | — | All REST tools |
| `WP_REST_APP_PASSWORD` | — | All REST tools |

If `WP_REST_USER` or `WP_REST_APP_PASSWORD` is missing at startup, `RestApiAdapter` is set to `null` in `index.ts`. Each REST tool checks for `null` and returns a clear setup error rather than crashing the server.

## 4. New Tools

### 4.1 create_post

- **Endpoint:** `POST /wp-json/wp/v2/{post_type}`
- **Input:** `title` (required), `content` (optional), `status` (`draft`|`publish`|`private`, default `draft`), `post_type` (`post`|`page`, default `post`)
- **Returns:** `{ id, link, status, title }`

### 4.2 update_post

- **Endpoint:** `POST /wp-json/wp/v2/posts/{id}`
- **Input:** `id` (required), `title`, `content`, `status` (all optional)
- Only sends fields that are explicitly provided.
- **Returns:** `{ id, link, status, title }`

### 4.3 delete_post

- **Endpoint:** `DELETE /wp-json/wp/v2/posts/{id}`
- **Input:** `id` (required), `force` (default `false`), `dryRun` (default `false`)
- `dryRun: true` → returns `{ wouldDelete: { id, title }, action: "trash"|"permanent" }` without calling the API.
- `force: false` → moves to WordPress Trash (recoverable for 30 days).
- `force: true` → permanent delete, no recovery.

### 4.4 create_product

- **Endpoint:** `POST /wp-json/wc/v3/products`
- **Input:** `name` (required), `description`, `regular_price`, `status` (`draft`|`publish`, default `draft`), `type` (`simple`|`variable`, default `simple`)
- Returns `{ id, name, permalink, status }`

### 4.5 update_product

- **Endpoint:** `PUT /wp-json/wc/v3/products/{id}`
- **Input:** `id` (required), `name`, `description`, `regular_price`, `status` (all optional)

### 4.6 delete_product

- Same `dryRun` / `force` contract as `delete_post`.
- **Endpoint:** `DELETE /wp-json/wc/v3/products/{id}?force={force}`

### 4.7 activate_plugin

- **Input:** `slug` (required, e.g. `contact-form-7`)
- Checks slug against `PLUGIN_BLOCKLIST` before calling WP-CLI.
- Calls `wp plugin activate {slug}` via `WpCliAdapter`.

### 4.8 deactivate_plugin

- **Input:** `slug` (required)
- Same blocklist check.
- Calls `wp plugin deactivate {slug}`.

**Plugin blocklist** (hardcoded in `activate-plugin.tool.ts` and `deactivate-plugin.tool.ts`):

```
woocommerce, woocommerce-payments, wordfence,
updraftplus, really-simple-ssl, wp-rocket,
w3-total-cache, redis-cache
```

## 5. Guard Fixes (command.guard.ts)

### 5.1 Fix wc product vulnerability

Current code allows any `wc product *` subcommand because it only checks the first two args.

**Fix:** Change `allowedCommands` entry from `"wc product"` to `"wc product list"` and update the signature-building logic to include the third arg when `root === "wc"`.

### 5.2 Allowlist additions

Add two new entries:
```
"plugin activate"
"plugin deactivate"
```

`blockedRoots` still contains `"plugin"` to block all other plugin subcommands. The allowlist check runs before the blocked-roots check, so `plugin activate` and `plugin deactivate` are permitted while `plugin install`, `plugin delete`, etc. remain blocked.

## 6. Error Handling

| Condition | Response |
|---|---|
| Missing `WP_REST_USER` / `WP_REST_APP_PASSWORD` | `{ error: "REST API not configured — set WP_REST_USER and WP_REST_APP_PASSWORD" }` |
| HTTP 401 | `{ error: "Invalid credentials — check WP_REST_APP_PASSWORD" }` |
| HTTP 404 | `{ error: "Resource not found (id: {id})" }` |
| HTTP 403 | `{ error: "Permission denied — check Application Password scope" }` |
| Timeout | `{ error: "REST API request timed out after 15s" }` |
| WooCommerce not active | `{ error: "WooCommerce REST API unavailable — is WooCommerce active?" }` |
| Plugin in blocklist | `{ error: "Plugin '{slug}' is in the protected blocklist and cannot be activated/deactivated" }` |
| `dryRun: true` on delete | `{ wouldDelete: {...}, action: "trash"|"permanent", dryRun: true }` — no API call |

## 7. Testing

- Unit tests for `command.guard.ts`: verify `wc product list` passes, `wc product delete` is now blocked, `plugin activate` passes, `plugin deactivate` passes, blocklisted plugin slugs are rejected.
- Unit test for `RestApiAdapter`: mock `fetch`, verify Basic Auth header, timeout behavior, and error mapping.
- Existing 12 tests must continue to pass unchanged.
- Smoke tests: existing `smoke:mcp`, `smoke:wp-cli`, `smoke:local-write` must still pass.

## 8. Setup Instructions (for claude_desktop_config.json)

```json
{
  "mcpServers": {
    "local-wp-mcp": {
      "command": "node",
      "args": ["/path/to/local-wp-mcp/dist/index.js"],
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

Application Password được tạo tại: WP Admin → Users → Your Profile → Application Passwords.
