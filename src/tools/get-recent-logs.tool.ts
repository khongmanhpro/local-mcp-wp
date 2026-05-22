import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { LocalWpAdapter } from "../adapters/localwp.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

const inputSchema = {
  maxFiles: z.number().int().min(1).max(10).optional().default(5),
  maxBytes: z.number().int().min(100).max(20000).optional().default(4000),
};

export function registerGetRecentLogsTool(server: McpServer, localWp: LocalWpAdapter): void {
  server.registerTool(
    "get_recent_logs",
    {
      title: "Get recent Local WP logs",
      description: "Read recent .log/.txt files from the Local WP logs directory with truncation.",
      inputSchema,
    },
    async ({ maxFiles, maxBytes }) => {
      try {
        return textResponse(await localWp.recentLogs(maxFiles, maxBytes));
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
