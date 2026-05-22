import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { LocalWpAdapter } from "../adapters/localwp.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

export function registerGetProjectStructureTool(server: McpServer, localWp: LocalWpAdapter): void {
  server.registerTool(
    "get_project_structure",
    {
      title: "Get Local WP project structure",
      description:
        "Return a compact project tree for the WORKMAN JSC Local WP site without dumping WordPress core.",
      inputSchema: {},
    },
    async () => {
      try {
        return textResponse(await localWp.structure());
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
