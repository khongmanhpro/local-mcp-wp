import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { RestApiAdapter } from "../adapters/rest-api.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { mapRestError, missingCredentialsResponse } from "./rest-helpers.js";
import { textResponse } from "./tool-response.js";

const inputSchema = {
  id: z.number().int().positive().describe("Post or page ID"),
  force: z
    .boolean()
    .optional()
    .default(false)
    .describe("true = permanent delete, false (default) = move to Trash"),
  dryRun: z.boolean().optional().default(false).describe("true = preview action without deleting"),
};

interface WpPost {
  id: number;
  status: string;
  title: { rendered: string };
}

export function registerDeletePostTool(server: McpServer, restApi: RestApiAdapter | null): void {
  server.registerTool(
    "delete_post",
    {
      title: "Delete WordPress post or page",
      description:
        "Move a post to Trash (default) or permanently delete it. Use dryRun:true to preview.",
      inputSchema,
    },
    async ({ id, force, dryRun }) => {
      if (!restApi) return missingCredentialsResponse();

      try {
        if (dryRun) {
          const peek = await restApi.get<WpPost>(`/wp-json/wp/v2/posts/${id}`);
          if (!peek.ok) return textResponse({ error: mapRestError(peek) }, true);

          return textResponse({
            wouldDelete: { id, title: peek.data!.title.rendered },
            action: force ? "permanent" : "trash",
            dryRun: true,
          });
        }

        const result = await restApi.delete<WpPost>(`/wp-json/wp/v2/posts/${id}?force=${force}`);
        if (!result.ok) return textResponse({ error: mapRestError(result) }, true);

        return textResponse({
          id: result.data!.id,
          action: force ? "permanently_deleted" : "trashed",
        });
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
