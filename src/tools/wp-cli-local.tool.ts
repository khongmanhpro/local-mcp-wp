import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { WpCliAdapter } from "../adapters/wp-cli.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse, truncate } from "./tool-response.js";

const inputSchema = {
  args: z
    .array(z.string())
    .min(2)
    .describe("Allowlisted WP-CLI args after wp, e.g. ['plugin', 'list']"),
  json: z.boolean().optional().default(false).describe("Append --format=json when supported"),
};

export function registerWpCliLocalTool(server: McpServer, wpcli: WpCliAdapter): void {
  server.registerTool(
    "wp_cli_local",
    {
      title: "Run allowlisted local WP-CLI command",
      description:
        "Run a safe allowlisted WP-CLI command in the Local WP WordPress root. Arbitrary commands are blocked.",
      inputSchema,
    },
    async ({ args, json }) => {
      try {
        const result = await wpcli.run(args, { json });
        return textResponse(
          {
            exitCode: result.exitCode,
            success: result.exitCode === 0,
            stdout: truncate(result.stdout, 12_000),
            stderr: truncate(result.stderr, 4_000),
            parsed: result.parsed ?? null,
          },
          result.exitCode !== 0,
        );
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
