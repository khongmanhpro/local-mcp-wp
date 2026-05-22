import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { RestApiAdapter } from "../adapters/rest-api.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { mapRestError, missingCredentialsResponse } from "./rest-helpers.js";
import { textResponse } from "./tool-response.js";

const inputSchema = {
  title: z.string().min(1).describe("Post title"),
  content: z.string().optional().default("").describe("Post body, HTML allowed"),
  status: z
    .enum(["draft", "publish", "private"])
    .optional()
    .default("draft")
    .describe("Post status"),
  post_type: z
    .enum(["post", "page"])
    .optional()
    .default("post")
    .describe("post or page"),
};

interface WpPost {
  id: number;
  link: string;
  status: string;
  title: { rendered: string };
}

export function registerCreatePostTool(server: McpServer, restApi: RestApiAdapter | null): void {
  server.registerTool(
    "create_post",
    {
      title: "Create WordPress post or page",
      description: "Create a new post or page via the WordPress REST API. Defaults to draft status.",
      inputSchema,
    },
    async ({ title, content, status, post_type }) => {
      if (!restApi) return missingCredentialsResponse();

      try {
        const endpoint = post_type === "page" ? "/wp-json/wp/v2/pages" : "/wp-json/wp/v2/posts";
        const result = await restApi.post<WpPost>(endpoint, { title, content, status });
        if (!result.ok) return textResponse({ error: mapRestError(result) }, true);

        return textResponse({
          id: result.data!.id,
          link: result.data!.link,
          status: result.data!.status,
          title: result.data!.title.rendered,
        });
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
