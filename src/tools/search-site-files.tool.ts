import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FilesystemAdapter } from "../adapters/filesystem.adapter.js";
import type { LocalWpConfig } from "../config.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

const inputSchema = {
  query: z.string().min(1).describe("Literal text to search for"),
  scope: z
    .enum(["child_theme", "plugins"])
    .optional()
    .default("child_theme")
    .describe("Search scope. Plugins is read-only and can be larger."),
};

export function registerSearchSiteFilesTool(
  server: McpServer,
  cfg: LocalWpConfig,
  fs: FilesystemAdapter,
): void {
  server.registerTool(
    "search_site_files",
    {
      title: "Search Local WP files",
      description: "Search child theme by default, or plugins read-only, excluding large generated folders.",
      inputSchema,
    },
    async ({ query, scope }) => {
      try {
        const scopePath = scope === "plugins" ? cfg.pluginsPath : cfg.childThemePath;
        const matches = await fs.searchSiteFiles(query, scopePath, cfg.limits.maxSearchResults);
        return textResponse({ scope, scopePath, matches });
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
