import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { RestApiAdapter } from "../adapters/rest-api.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { mapRestError, missingCredentialsResponse } from "./rest-helpers.js";
import { textResponse } from "./tool-response.js";

const inputSchema = {
  id: z.number().int().positive().describe("Post or page ID"),
  title: z.string().min(1).optional().describe("New title"),
  content: z.string().optional().describe("New body content, HTML allowed"),
  status: z.enum(["draft", "publish", "private"]).optional().describe("New status"),
};

interface WpPost {
  id: number;
  link: string;
  status: string;
  title: { rendered: string };
}

export function registerUpdatePostTool(server: McpServer, restApi: RestApiAdapter | null): void {
  server.registerTool(
    "update_post",
    {
      title: "Update WordPress post or page",
      description: "Update title, content, or status of a post or page by ID.",
      inputSchema,
    },
    async ({ id, title, content, status }) => {
      if (!restApi) return missingCredentialsResponse();

      try {
        const body: Record<string, unknown> = {};
        if (title !== undefined) body.title = title;
        if (content !== undefined) body.content = content;
        if (status !== undefined) body.status = status;

        const result = await restApi.post<WpPost>(`/wp-json/wp/v2/posts/${id}`, body);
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
