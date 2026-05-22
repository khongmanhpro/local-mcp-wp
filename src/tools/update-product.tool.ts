import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { RestApiAdapter } from "../adapters/rest-api.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { mapRestError, missingCredentialsResponse } from "./rest-helpers.js";
import { textResponse } from "./tool-response.js";

const inputSchema = {
  id: z.number().int().positive().describe("Product ID"),
  name: z.string().min(1).optional().describe("New product name"),
  description: z.string().optional().describe("New description, HTML allowed"),
  regular_price: z.string().optional().describe('New price as string, e.g. "149.00"'),
  status: z.enum(["draft", "publish"]).optional().describe("New status"),
};

interface WcProduct {
  id: number;
  name: string;
  permalink: string;
  status: string;
}

export function registerUpdateProductTool(
  server: McpServer,
  restApi: RestApiAdapter | null,
): void {
  server.registerTool(
    "update_product",
    {
      title: "Update WooCommerce product",
      description: "Update name, description, price, or status of a WooCommerce product by ID.",
      inputSchema,
    },
    async ({ id, name, description, regular_price, status }) => {
      if (!restApi) return missingCredentialsResponse();

      try {
        const body: Record<string, unknown> = {};
        if (name !== undefined) body.name = name;
        if (description !== undefined) body.description = description;
        if (regular_price !== undefined) body.regular_price = regular_price;
        if (status !== undefined) body.status = status;

        const result = await restApi.put<WcProduct>(`/wp-json/wc/v3/products/${id}`, body);
        if (!result.ok) return textResponse({ error: mapRestError(result) }, true);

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
