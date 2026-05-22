import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FilesystemAdapter } from "../adapters/filesystem.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

const inputSchema = {
  path: z.string().min(1).describe("Path relative to workmanjsc-child, e.g. style.css"),
  search: z.string().min(1).describe("Exact text to replace"),
  replacement: z.string().describe("Replacement text"),
};

export function registerPatchThemeFileTool(server: McpServer, fs: FilesystemAdapter): void {
  server.registerTool(
    "patch_theme_file",
    {
      title: "Patch child theme file with backup",
      description:
        "Replace exact text in a workmanjsc-child file. Creates a managed backup before changing the file.",
      inputSchema,
    },
    async ({ path, search, replacement }) => {
      try {
        return textResponse(await fs.patchThemeFile(path, search, replacement));
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
