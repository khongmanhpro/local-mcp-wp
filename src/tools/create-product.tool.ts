import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { RestApiAdapter } from "../adapters/rest-api.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { mapRestError, missingCredentialsResponse } from "./rest-helpers.js";
import { textResponse } from "./tool-response.js";

const inputSchema = {
  name: z.string().min(1).describe("Product name"),
  description: z.string().optional().default("").describe("Product description, HTML allowed"),
  regular_price: z.string().optional().default("").describe('Price as string, e.g. "99.00"'),
  status: z.enum(["draft", "publish"]).optional().default("draft").describe("Product status"),
  type: z.enum(["simple", "variable"]).optional().default("simple").describe("Product type"),
};

interface WcProduct {
  id: number;
  name: string;
  permalink: string;
  status: string;
}

export function registerCreateProductTool(
  server: McpServer,
  restApi: RestApiAdapter | null,
): void {
  server.registerTool(
    "create_product",
    {
      title: "Create WooCommerce product",
      description: "Create a new WooCommerce product. Defaults to draft status.",
      inputSchema,
    },
    async ({ name, description, regular_price, status, type }) => {
      if (!restApi) return missingCredentialsResponse();

      try {
        const result = await restApi.post<WcProduct>("/wp-json/wc/v3/products", {
          name,
          description,
          regular_price,
          status,
          type,
        });

        if (!result.ok) {
          if (result.status === 404) {
            return textResponse(
              { error: "WooCommerce REST API unavailable - is WooCommerce active?" },
              true,
            );
          }

          return textResponse({ error: mapRestError(result) }, true);
        }

        return textResponse({
          id: result.data!.id,
          name: result.data!.name,
          permalink: result.data!.permalink,
          status: result.data!.status,
        });
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
