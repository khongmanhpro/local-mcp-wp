import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { WpCliAdapter } from "../adapters/wp-cli.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

const PLUGIN_BLOCKLIST = new Set([
  "woocommerce",
  "woocommerce-payments",
  "wordfence",
  "updraftplus",
  "really-simple-ssl",
  "wp-rocket",
  "w3-total-cache",
  "redis-cache",
]);

const inputSchema = {
  slug: z
    .string()
    .min(1)
    .describe('Plugin slug as it appears in wp-content/plugins, e.g. "contact-form-7"'),
};

export function registerDeactivatePluginTool(server: McpServer, wpcli: WpCliAdapter): void {
  server.registerTool(
    "deactivate_plugin",
    {
      title: "Deactivate WordPress plugin",
      description:
        "Deactivate a plugin by slug via WP-CLI. Critical system plugins are blocklisted.",
      inputSchema,
    },
    async ({ slug }) => {
      try {
        if (PLUGIN_BLOCKLIST.has(slug)) {
          return textResponse(
            {
              error: `Plugin '${slug}' is in the protected blocklist and cannot be managed via MCP`,
              blocklist: [...PLUGIN_BLOCKLIST],
            },
            true,
          );
        }

        const result = await wpcli.run(["plugin", "deactivate", slug]);
        return textResponse(result, result.exitCode !== 0);
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
