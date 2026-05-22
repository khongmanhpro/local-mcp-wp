import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { LocalWpAdapter } from "../adapters/localwp.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

export function registerGetWpConfigSummaryTool(server: McpServer, localWp: LocalWpAdapter): void {
  server.registerTool(
    "get_wp_config_summary",
    {
      title: "Get redacted wp-config summary",
      description: "Read wp-config.php and return useful metadata with database credentials redacted.",
      inputSchema: {},
    },
    async () => {
      try {
        return textResponse(await localWp.wpConfigSummary());
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
