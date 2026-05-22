import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPathGuard } from "../src/guards/path.guard.js";
import { FilesystemAdapter } from "../src/adapters/filesystem.adapter.js";
import { LocalWpAdapter } from "../src/adapters/localwp.adapter.js";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "local-wp-mcp-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("local WP adapter", () => {
  it("summarizes wp-config without leaking credentials", async () => {
    const cfg = makeConfig(dir);
    await mkdir(cfg.wpRoot, { recursive: true });
    await writeFile(
      cfg.wpConfigPath,
      [
        "<?php",
        "define( 'DB_NAME', 'workman_db' );",
        "define( 'DB_USER', 'root' );",
        "define( 'DB_PASSWORD', 'secret-password' );",
        "define( 'DB_HOST', 'localhost:/tmp/mysql.sock' );",
        "$table_prefix = 'wp_';",
      ].join("\n"),
    );
    const adapter = makeAdapter(cfg);

    const summary = await adapter.wpConfigSummary();

    expect(summary.dbName).toBe("workman_db");
    expect(summary.dbUser).toBe("[redacted]");
    expect(summary.dbPassword).toBe("[redacted]");
    expect(JSON.stringify(summary)).not.toContain("secret-password");
  });

  it("returns recent log files with truncated content", async () => {
    const cfg = makeConfig(dir);
    await mkdir(cfg.logsPath, { recursive: true });
    await writeFile(join(cfg.logsPath, "php-error.log"), "first\nsecond\nthird\n");
    const adapter = makeAdapter(cfg);

    const logs = await adapter.recentLogs(2, 12);

    expect(logs).toHaveLength(1);
    expect(logs[0]?.content).toBe("first\nsecond");
    expect(logs[0]?.truncated).toBe(true);
  });
});

function makeConfig(projectRoot: string) {
  const wpRoot = join(projectRoot, "app/public");
  const wpContentPath = join(wpRoot, "wp-content");
  const childThemePath = join(wpContentPath, "themes/workmanjsc-child");
  return {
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
    server: { name: "test", version: "0.0.0" },
    limits: { maxReadBytes: 100, maxSearchResults: 10 },
  } as const;
}

function makeAdapter(cfg: ReturnType<typeof makeConfig>) {
  const guard = createPathGuard({ projectRoot: cfg.projectRoot, childThemePath: cfg.childThemePath });
  const fs = new FilesystemAdapter({ projectRoot: cfg.projectRoot, backupRoot: cfg.backupRoot, guard });
  return new LocalWpAdapter(cfg, fs);
}
