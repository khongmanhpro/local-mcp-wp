import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { WpCliAdapter } from "../adapters/wp-cli.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

export function registerGetWpStatusTool(server: McpServer, wpcli: WpCliAdapter): void {
  server.registerTool(
    "get_wp_status",
    {
      title: "Get WordPress status",
      description: "Return active themes/plugins and home/siteurl options through allowlisted WP-CLI commands.",
      inputSchema: {},
    },
    async () => {
      try {
        const [themes, plugins, home, siteurl] = await Promise.all([
          wpcli.run(["theme", "list"], { json: true }),
          wpcli.run(["plugin", "list"], { json: true }),
          wpcli.run(["option", "get", "home"]),
          wpcli.run(["option", "get", "siteurl"]),
        ]);
        return textResponse({
          themes,
          plugins,
          options: {
            home: home.stdout,
            siteurl: siteurl.stdout,
          },
        });
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
