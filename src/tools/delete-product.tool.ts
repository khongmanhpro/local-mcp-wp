import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { RestApiAdapter } from "../adapters/rest-api.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { mapRestError, missingCredentialsResponse } from "./rest-helpers.js";
import { textResponse } from "./tool-response.js";

const inputSchema = {
  id: z.number().int().positive().describe("Product ID"),
  force: z
    .boolean()
    .optional()
    .default(false)
    .describe("true = permanent delete, false (default) = move to Trash"),
  dryRun: z.boolean().optional().default(false).describe("true = preview action without deleting"),
};

interface WcProduct {
  id: number;
  name: string;
}

export function registerDeleteProductTool(
  server: McpServer,
  restApi: RestApiAdapter | null,
): void {
  server.registerTool(
    "delete_product",
    {
      title: "Delete WooCommerce product",
      description:
        "Move a product to Trash (default) or permanently delete it. Use dryRun:true to preview.",
      inputSchema,
    },
    async ({ id, force, dryRun }) => {
      if (!restApi) return missingCredentialsResponse();

      try {
        if (dryRun) {
          const peek = await restApi.get<WcProduct>(`/wp-json/wc/v3/products/${id}`);
          if (!peek.ok) return textResponse({ error: mapRestError(peek) }, true);

          return textResponse({
            wouldDelete: { id, name: peek.data!.name },
            action: force ? "permanent" : "trash",
            dryRun: true,
          });
        }

        const result = await restApi.delete<WcProduct>(
          `/wp-json/wc/v3/products/${id}?force=${force}`,
        );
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
