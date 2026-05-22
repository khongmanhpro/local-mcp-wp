import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { WpCliAdapter } from "../adapters/wp-cli.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

const inputSchema = {
  limit: z.number().int().min(1).max(100).optional().default(20),
};

export function registerListProductsTool(server: McpServer, wpcli: WpCliAdapter): void {
  server.registerTool(
    "list_products",
    {
      title: "List WooCommerce products",
      description: "List WooCommerce products using the allowlisted `wp wc product list` command.",
      inputSchema,
    },
    async ({ limit }) => {
      try {
        const result = await wpcli.run(["wc", "product", "list", `--per_page=${limit}`], {
          json: true,
        });
        return textResponse(result, result.exitCode !== 0);
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
