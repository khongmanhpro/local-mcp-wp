import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { LocalWpAdapter } from "../adapters/localwp.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

export function registerPingLocalWpTool(server: McpServer, localWp: LocalWpAdapter): void {
  server.registerTool(
    "ping_local_wp",
    {
      title: "Ping Local WP project",
      description:
        "Check whether the configured Local WP project has the expected WORKMAN JSC structure.",
      inputSchema: {},
    },
    async () => {
      try {
        const health = await localWp.health();
        return textResponse(health, health.status !== "ready");
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
