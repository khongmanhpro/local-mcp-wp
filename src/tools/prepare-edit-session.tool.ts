import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FilesystemAdapter } from "../adapters/filesystem.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

const inputSchema = {
  note: z.string().max(500).optional().describe("Short reason for this edit session"),
};

export function registerPrepareEditSessionTool(server: McpServer, fs: FilesystemAdapter): void {
  server.registerTool(
    "prepare_edit_session",
    {
      title: "Prepare child theme edit session",
      description:
        "Snapshot text/code files in workmanjsc-child before a design/edit workflow.",
      inputSchema,
    },
    async ({ note }) => {
      try {
        return textResponse(await fs.prepareEditSession(note));
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
