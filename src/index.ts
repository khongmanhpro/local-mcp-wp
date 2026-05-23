#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { config } from "./config.js";
import { FilesystemAdapter } from "./adapters/filesystem.adapter.js";
import { LocalWpAdapter } from "./adapters/localwp.adapter.js";
import { RestApiAdapter } from "./adapters/rest-api.adapter.js";
import { WpCliAdapter } from "./adapters/wp-cli.adapter.js";
import { createPathGuard } from "./guards/path.guard.js";
import { logger, logError } from "./utils/logger.js";
import { registerActivatePluginTool } from "./tools/activate-plugin.tool.js";
import { registerGetProjectStructureTool } from "./tools/get-project-structure.tool.js";
import { registerGetDesignContextTool } from "./tools/get-design-context.tool.js";
import { registerDeactivatePluginTool } from "./tools/deactivate-plugin.tool.js";
import { registerDiagnoseWpCliTool } from "./tools/diagnose-wp-cli.tool.js";
import { registerGetRecentLogsTool } from "./tools/get-recent-logs.tool.js";
import { registerGetWpConfigSummaryTool } from "./tools/get-wp-config-summary.tool.js";
import { registerGetWpStatusTool } from "./tools/get-wp-status.tool.js";
import { registerListPluginsTool } from "./tools/list-plugins.tool.js";
import { registerListPostsTool } from "./tools/list-posts.tool.js";
import { registerListProductsTool } from "./tools/list-products.tool.js";
import { registerListThemesTool } from "./tools/list-themes.tool.js";
import { registerBackupThemeFileTool } from "./tools/backup-theme-file.tool.js";
import { registerClearCacheTool } from "./tools/clear-cache.tool.js";
import { registerCreatePostTool } from "./tools/create-post.tool.js";
import { registerCreateProductTool } from "./tools/create-product.tool.js";
import { registerDeletePostTool } from "./tools/delete-post.tool.js";
import { registerDeleteProductTool } from "./tools/delete-product.tool.js";
import { registerListBackupsTool } from "./tools/list-backups.tool.js";
import { registerPatchThemeFileTool } from "./tools/patch-theme-file.tool.js";
import { registerFinishEditSessionTool } from "./tools/finish-edit-session.tool.js";
import { registerPingLocalWpTool } from "./tools/ping-local-wp.tool.js";
import { registerPrepareEditSessionTool } from "./tools/prepare-edit-session.tool.js";
import { registerReadThemeFileTool } from "./tools/read-theme-file.tool.js";
import { registerRestoreBackupTool } from "./tools/restore-backup.tool.js";
import { registerSearchSiteFilesTool } from "./tools/search-site-files.tool.js";
import { registerUpdatePostTool } from "./tools/update-post.tool.js";
import { registerUpdateProductTool } from "./tools/update-product.tool.js";
import { registerWriteThemeFileTool } from "./tools/write-theme-file.tool.js";
import { registerWpCliLocalTool } from "./tools/wp-cli-local.tool.js";

async function main(): Promise<void> {
  logger.info({ projectRoot: config.projectRoot }, "Starting local-wp-mcp");

  const guard = createPathGuard({
    projectRoot: config.projectRoot,
    childThemePath: config.childThemePath,
  });
  const fs = new FilesystemAdapter({
    projectRoot: config.projectRoot,
    backupRoot: config.backupRoot,
    guard,
  });
  const wpcli = new WpCliAdapter(
    config.wpRoot,
    config.localRuntime.wpCliBin ?? undefined,
    config.localRuntime.phpBin,
    config.localRuntime.wpCliPhar,
    config.localRuntime.phpIni,
    config.localRuntime.mysqlSocket,
  );
  const localWp = new LocalWpAdapter(config, fs);
  const restApi =
    config.rest.url && config.rest.user && config.rest.appPassword
      ? new RestApiAdapter(config.rest.url, config.rest.user, config.rest.appPassword)
      : null;

  if (!restApi) {
    logger.warn("WP_REST_USER or WP_REST_APP_PASSWORD not set - REST API tools will return errors");
  }

  const server = new McpServer({
    name: config.server.name,
    version: config.server.version,
  });

  registerPingLocalWpTool(server, localWp);
  registerGetProjectStructureTool(server, localWp);
  registerGetDesignContextTool(server, localWp, wpcli);
  registerGetWpConfigSummaryTool(server, localWp);
  registerGetRecentLogsTool(server, localWp);
  registerListThemesTool(server, config, fs, wpcli);
  registerListPluginsTool(server, config, fs, wpcli);
  registerReadThemeFileTool(server, config, fs);
  registerSearchSiteFilesTool(server, config, fs);
  registerBackupThemeFileTool(server, fs);
  registerWriteThemeFileTool(server, fs);
  registerPatchThemeFileTool(server, fs);
  registerListBackupsTool(server, fs);
  registerRestoreBackupTool(server, fs);
  registerPrepareEditSessionTool(server, fs);
  registerFinishEditSessionTool(server, fs);
  registerWpCliLocalTool(server, wpcli);
  registerDiagnoseWpCliTool(server, config, wpcli);
  registerClearCacheTool(server, wpcli);
  registerGetWpStatusTool(server, wpcli);
  registerListPostsTool(server, wpcli);
  registerListProductsTool(server, wpcli);
  registerCreatePostTool(server, restApi);
  registerUpdatePostTool(server, restApi);
  registerDeletePostTool(server, restApi);
  registerCreateProductTool(server, restApi);
  registerUpdateProductTool(server, restApi);
  registerDeleteProductTool(server, restApi);
  registerActivatePluginTool(server, wpcli);
  registerDeactivatePluginTool(server, wpcli);

  await server.connect(new StdioServerTransport());
  logger.info("local-wp-mcp ready on stdio");
}

process.on("uncaughtException", (error) => {
  logError("uncaughtException", error);
  process.exit(1);
});

process.on("unhandledRejection", (error) => {
  logError("unhandledRejection", error);
  process.exit(1);
});

main().catch((error) => {
  logError("main", error);
  process.exit(1);
});
