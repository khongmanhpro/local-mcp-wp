import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { LocalWpConfig } from "../config.js";
import type { WpCliAdapter } from "../adapters/wp-cli.adapter.js";
import { errorMessage } from "../utils/logger.js";
import { textResponse } from "./tool-response.js";

export function registerDiagnoseWpCliTool(
  server: McpServer,
  cfg: LocalWpConfig,
  wpcli: WpCliAdapter,
): void {
  server.registerTool(
    "diagnose_wp_cli",
    {
      title: "Diagnose Local WP WP-CLI",
      description:
        "Report discovered Local WP binaries and run a safe `wp option get home` probe.",
      inputSchema: {},
    },
    async () => {
      try {
        const probe = await wpcli.run(["option", "get", "home"]);
        return textResponse({
          projectRoot: cfg.projectRoot,
          wpRoot: cfg.wpRoot,
          localRuntime: cfg.localRuntime,
          probe: {
            command: "wp option get home",
            exitCode: probe.exitCode,
            stdout: probe.stdout,
            stderr: probe.stderr,
          },
          hint:
            probe.exitCode === 0
              ? null
              : "If this reports a database connection error, compare wp-config.php credentials with Local's site metadata or start/restart the site in Local.",
        }, probe.exitCode !== 0);
      } catch (error) {
        return textResponse({ error: errorMessage(error) }, true);
      }
    },
  );
}
