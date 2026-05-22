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
