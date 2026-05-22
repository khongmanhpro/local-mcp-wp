import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FilesystemAdapter } from "../adapters/filesystem.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

const inputSchema = {
  path: z.string().min(1).describe("Path relative to workmanjsc-child, e.g. style.css"),
};

export function registerBackupThemeFileTool(server: McpServer, fs: FilesystemAdapter): void {
  server.registerTool(
    "backup_theme_file",
    {
      title: "Backup child theme file",
      description: "Create a managed backup for an existing workmanjsc-child file.",
      inputSchema,
    },
    async ({ path }) => {
      try {
        return textResponse(await fs.backupThemeFile(path));
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
