import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FilesystemAdapter } from "../adapters/filesystem.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

export function registerListBackupsTool(server: McpServer, fs: FilesystemAdapter): void {
  server.registerTool(
    "list_backups",
    {
      title: "List managed backups",
      description: "List files under the Local WP MCP managed backup directory.",
      inputSchema: {},
    },
    async () => {
      try {
        return textResponse(await fs.listBackups());
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
