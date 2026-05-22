import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { discoverLocalWpRuntime } from "./adapters/local-runtime.adapter.js";

const projectRoot = resolve(
  process.env.LOCAL_WP_PROJECT_ROOT ??
    join(homedir(), "Local Sites", "workmanksc"),
);
const wpRoot = join(projectRoot, "app", "public");
const wpContentPath = join(wpRoot, "wp-content");
const childThemePath = join(wpContentPath, "themes", "workmanjsc-child");
const localRuntime = discoverLocalWpRuntime({ projectRoot });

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
  server: {
    name: "local-wp-mcp",
    version: "0.1.0",
  },
  limits: {
    maxReadBytes: 80_000,
    maxSearchResults: 80,
  },
} as const;

export type LocalWpConfig = typeof config;
