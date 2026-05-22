import { describe, expect, it } from "vitest";
import { validateWpCliArgs } from "../src/guards/command.guard.js";
import { WpCliAdapter } from "../src/adapters/wp-cli.adapter.js";

describe("WP-CLI command guard", () => {
  it("allows the MVP read and cache commands", () => {
    expect(validateWpCliArgs(["plugin", "list", "--format=json"]).allowed).toBe(true);
    expect(validateWpCliArgs(["theme", "list"]).allowed).toBe(true);
    expect(validateWpCliArgs(["option", "get", "home"]).allowed).toBe(true);
    expect(validateWpCliArgs(["post", "list", "--post_type=page"]).allowed).toBe(true);
    expect(validateWpCliArgs(["wc", "product", "list"]).allowed).toBe(true);
    expect(validateWpCliArgs(["cache", "flush"]).allowed).toBe(true);
    expect(validateWpCliArgs(["rewrite", "flush"]).allowed).toBe(true);
  });

  it("blocks destructive and arbitrary commands", () => {
    expect(validateWpCliArgs(["db", "reset"]).allowed).toBe(false);
    expect(validateWpCliArgs(["plugin", "delete", "woocommerce"]).allowed).toBe(false);
    expect(validateWpCliArgs(["search-replace", "a", "b"]).allowed).toBe(false);
  });
});

describe("WP-CLI adapter", () => {
  it("returns exit 127 when the wp binary is missing", async () => {
    const adapter = new WpCliAdapter("/tmp", "/definitely/missing/wp");

    const result = await adapter.run(["plugin", "list"]);

    expect(result.exitCode).toBe(127);
    expect(result.stderr).toMatch(/not found/i);
  });
});
