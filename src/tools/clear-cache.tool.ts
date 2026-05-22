import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { WpCliAdapter } from "../adapters/wp-cli.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

export function registerClearCacheTool(server: McpServer, wpcli: WpCliAdapter): void {
  server.registerTool(
    "clear_cache",
    {
      title: "Clear WordPress cache",
      description: "Run the allowlisted `wp cache flush` command in the Local WP site.",
      inputSchema: {},
    },
    async () => {
      try {
        const result = await wpcli.run(["cache", "flush"]);
        return textResponse(result, result.exitCode !== 0);
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
