import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FilesystemAdapter } from "../adapters/filesystem.adapter.js";
import type { WpCliAdapter } from "../adapters/wp-cli.adapter.js";
import type { LocalWpConfig } from "../config.js";
import { textResponse } from "./tool-response.js";

export function registerListPluginsTool(
  server: McpServer,
  cfg: LocalWpConfig,
  fs: FilesystemAdapter,
  wpcli: WpCliAdapter,
): void {
  server.registerTool(
    "list_plugins",
    {
      title: "List WordPress plugins",
      description: "Prefer WP-CLI plugin list and fall back to wp-content/plugins directories.",
      inputSchema: {},
    },
    async () => {
      const wpCli = await wpcli.run(["plugin", "list"], { json: true });
      const folders = await fs.listDirectories(cfg.pluginsPath);
      return textResponse({
        wpCli: {
          exitCode: wpCli.exitCode,
          plugins: wpCli.parsed ?? null,
          stderr: wpCli.stderr,
        },
        folders,
      });
    },
  );
}
