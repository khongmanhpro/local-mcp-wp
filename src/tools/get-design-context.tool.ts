import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { LocalWpAdapter } from "../adapters/localwp.adapter.js";
import type { WpCliAdapter } from "../adapters/wp-cli.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

export function registerGetDesignContextTool(
  server: McpServer,
  localWp: LocalWpAdapter,
  wpcli: WpCliAdapter,
): void {
  server.registerTool(
    "get_design_context",
    {
      title: "Get design workflow context",
      description:
        "Collect Local WP structure, redacted config, themes, plugins, and URL options for design agents.",
      inputSchema: {},
    },
    async () => {
      try {
        const [health, structure, configSummary, themes, plugins, home, siteurl] =
          await Promise.all([
            localWp.health(),
            localWp.structure(),
            localWp.wpConfigSummary(),
            wpcli.run(["theme", "list"], { json: true }),
            wpcli.run(["plugin", "list"], { json: true }),
            wpcli.run(["option", "get", "home"]),
            wpcli.run(["option", "get", "siteurl"]),
          ]);

        return textResponse({
          health,
          structure,
          configSummary,
          wpCli: {
            themes,
            plugins,
            options: {
              home: home.stdout,
              siteurl: siteurl.stdout,
            },
          },
        });
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
