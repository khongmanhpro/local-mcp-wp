import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FilesystemAdapter } from "../adapters/filesystem.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

const inputSchema = {
  path: z.string().min(1).describe("Path relative to workmanjsc-child, e.g. style.css"),
  content: z.string().describe("Full new file content to write"),
};

export function registerWriteThemeFileTool(server: McpServer, fs: FilesystemAdapter): void {
  server.registerTool(
    "write_theme_file",
    {
      title: "Write child theme file with backup",
      description:
        "Write a file inside workmanjsc-child only. Existing files are backed up before writing.",
      inputSchema,
    },
    async ({ path, content }) => {
      try {
        return textResponse(await fs.writeThemeFile(path, content));
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
