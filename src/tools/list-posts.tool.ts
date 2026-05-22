import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { WpCliAdapter } from "../adapters/wp-cli.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

const inputSchema = {
  postType: z.string().min(1).optional().default("page"),
  limit: z.number().int().min(1).max(100).optional().default(20),
};

export function registerListPostsTool(server: McpServer, wpcli: WpCliAdapter): void {
  server.registerTool(
    "list_posts",
    {
      title: "List WordPress posts",
      description: "List WordPress posts/pages with an allowlisted `wp post list` command.",
      inputSchema,
    },
    async ({ postType, limit }) => {
      try {
        const result = await wpcli.run(
          ["post", "list", `--post_type=${postType}`, `--posts_per_page=${limit}`],
          { json: true },
        );
        return textResponse(result, result.exitCode !== 0);
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
