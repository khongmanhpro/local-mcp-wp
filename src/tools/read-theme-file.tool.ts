import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FilesystemAdapter } from "../adapters/filesystem.adapter.js";
import type { LocalWpConfig } from "../config.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

const inputSchema = {
  path: z.string().min(1).describe("Path relative to the workmanjsc-child theme, e.g. style.css"),
};

export function registerReadThemeFileTool(
  server: McpServer,
  cfg: LocalWpConfig,
  fs: FilesystemAdapter,
): void {
  server.registerTool(
    "read_theme_file",
    {
      title: "Read child theme file",
      description: "Read a file from workmanjsc-child only. Blocks parent theme and WordPress core reads.",
      inputSchema,
    },
    async ({ path }) => {
      try {
        return textResponse(await fs.readThemeFile(path, cfg.limits.maxReadBytes));
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
