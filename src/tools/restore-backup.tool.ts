import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FilesystemAdapter } from "../adapters/filesystem.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

const inputSchema = {
  backupPath: z
    .string()
    .min(1)
    .describe("Absolute backup path or path relative to the managed backup root"),
  targetPath: z.string().min(1).describe("Target path relative to workmanjsc-child"),
};

export function registerRestoreBackupTool(server: McpServer, fs: FilesystemAdapter): void {
  server.registerTool(
    "restore_backup",
    {
      title: "Restore child theme backup",
      description:
        "Restore a managed backup into workmanjsc-child. Backup path must stay inside .mcp-backups.",
      inputSchema,
    },
    async ({ backupPath, targetPath }) => {
      try {
        return textResponse(await fs.restoreThemeBackup(backupPath, targetPath));
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
