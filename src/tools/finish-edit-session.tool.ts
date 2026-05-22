import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FilesystemAdapter } from "../adapters/filesystem.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

const inputSchema = {
  sessionId: z.string().min(1).describe("Session id returned by prepare_edit_session"),
};

export function registerFinishEditSessionTool(server: McpServer, fs: FilesystemAdapter): void {
  server.registerTool(
    "finish_edit_session",
    {
      title: "Finish child theme edit session",
      description:
        "Compare current workmanjsc-child files to the edit session snapshot and report changed files.",
      inputSchema,
    },
    async ({ sessionId }) => {
      try {
        return textResponse(await fs.finishEditSession(sessionId));
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
