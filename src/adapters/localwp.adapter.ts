import { join } from "node:path";
import { readdir, readFile, stat } from "node:fs/promises";
import type { LocalWpConfig } from "../config.js";
import type { FilesystemAdapter } from "./filesystem.adapter.js";

export class LocalWpAdapter {
  constructor(
    private readonly cfg: LocalWpConfig,
    private readonly fs: FilesystemAdapter,
  ) {}

  async health(): Promise<Record<string, unknown>> {
    const checks = {
      projectRoot: await this.fs.isDirectory(this.cfg.projectRoot),
      wpRoot: await this.fs.isDirectory(this.cfg.wpRoot),
      wpConfig: await this.fs.exists(this.cfg.wpConfigPath),
      wpContent: await this.fs.isDirectory(this.cfg.wpContentPath),
      childTheme: await this.fs.isDirectory(this.cfg.childThemePath),
      logs: await this.fs.isDirectory(this.cfg.logsPath),
    };

    return {
      status: Object.values(checks).every(Boolean) ? "ready" : "degraded",
      paths: {
        projectRoot: this.cfg.projectRoot,
        wpRoot: this.cfg.wpRoot,
        childTheme: this.cfg.childThemePath,
        logs: this.cfg.logsPath,
      },
      localRuntime: this.cfg.localRuntime,
      checks,
    };
  }

  async structure(): Promise<Record<string, unknown>> {
    const themes = await this.fs.listDirectories(this.cfg.themesPath);
    const plugins = await this.fs.listDirectories(this.cfg.pluginsPath);
    const uploadYears = await this.fs.listDirectories(this.cfg.uploadsPath);

    return {
      projectRoot: this.cfg.projectRoot,
      wordpress: {
        root: this.cfg.wpRoot,
        wpConfig: this.cfg.wpConfigPath,
        wpContent: this.cfg.wpContentPath,
      },
      theme: {
        child: this.cfg.childThemePath,
        availableThemes: themes,
      },
      plugins: plugins.slice(0, 80),
      uploads: {
        root: this.cfg.uploadsPath,
        years: uploadYears,
      },
      logs: this.cfg.logsPath,
      backups: join(this.cfg.projectRoot, ".mcp-backups"),
      localRuntime: this.cfg.localRuntime,
    };
  }

  async wpConfigSummary(): Promise<Record<string, unknown>> {
    const content = await readFile(this.cfg.wpConfigPath, "utf8");
    return {
      path: this.cfg.wpConfigPath,
      dbName: parseDefine(content, "DB_NAME"),
      dbUser: parseDefine(content, "DB_USER") ? "[redacted]" : null,
      dbPassword: parseDefine(content, "DB_PASSWORD") ? "[redacted]" : null,
      dbHost: parseDefine(content, "DB_HOST") ? "[redacted]" : null,
      tablePrefix: parseTablePrefix(content),
      hasDebug: parseDefine(content, "WP_DEBUG"),
      hasLocalConfig: content.includes("Local Sites") || content.includes("local"),
    };
  }

  async recentLogs(maxFiles: number, maxBytes: number): Promise<Array<{
    path: string;
    bytes: number;
    truncated: boolean;
    content: string;
  }>> {
    const entries = await readdir(this.cfg.logsPath, { withFileTypes: true });
    const files = await Promise.all(
      entries
        .filter((entry) => entry.isFile() && /\.(log|txt)$/i.test(entry.name))
        .map(async (entry) => {
          const path = join(this.cfg.logsPath, entry.name);
          const fileStat = await stat(path);
          return { path, mtimeMs: fileStat.mtimeMs, size: fileStat.size };
        }),
    );

    const recent = files.sort((a, b) => b.mtimeMs - a.mtimeMs).slice(0, maxFiles);
    return Promise.all(
      recent.map(async (file) => {
        const data = await readFile(file.path);
        const truncated = data.byteLength > maxBytes;
        return {
          path: file.path,
          bytes: data.byteLength,
          truncated,
          content: data.subarray(0, maxBytes).toString("utf8"),
        };
      }),
    );
  }
}

function parseDefine(content: string, name: string): string | null {
  const regex = new RegExp(`define\\(\\s*['"]${name}['"]\\s*,\\s*['"]?([^'")]+)['"]?\\s*\\)`, "i");
  return regex.exec(content)?.[1]?.trim() ?? null;
}

function parseTablePrefix(content: string): string | null {
  return /\$table_prefix\s*=\s*['"]([^'"]+)['"]\s*;/i.exec(content)?.[1] ?? null;
}
