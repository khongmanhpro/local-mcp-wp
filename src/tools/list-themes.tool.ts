import { join } from "node:path";
import { readFile } from "node:fs/promises";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { FilesystemAdapter } from "../adapters/filesystem.adapter.js";
import type { WpCliAdapter } from "../adapters/wp-cli.adapter.js";
import type { LocalWpConfig } from "../config.js";
import { textResponse } from "./tool-response.js";

export function registerListThemesTool(
  server: McpServer,
  cfg: LocalWpConfig,
  fs: FilesystemAdapter,
  wpcli: WpCliAdapter,
): void {
  server.registerTool(
    "list_themes",
    {
      title: "List WordPress themes",
      description: "List themes in wp-content/themes and include active theme when WP-CLI is available.",
      inputSchema: {},
    },
    async () => {
      const names = await fs.listDirectories(cfg.themesPath);
      const themes = await Promise.all(
        names.map(async (name) => {
          const stylePath = join(cfg.themesPath, name, "style.css");
          const styleCss = await safeRead(stylePath);
          return {
            name,
            path: join(cfg.themesPath, name),
            hasStyleCss: styleCss !== null,
            template: parseHeader(styleCss, "Template"),
            themeName: parseHeader(styleCss, "Theme Name"),
          };
        }),
      );

      const active = await wpcli.run(["theme", "list"], { json: true });
      return textResponse({
        themes,
        activeThemes: active.parsed ?? null,
        wpCli: {
          exitCode: active.exitCode,
          stderr: active.stderr,
        },
      });
    },
  );
}

async function safeRead(path: string): Promise<string | null> {
  try {
    return await readFile(path, "utf8");
  } catch {
    return null;
  }
}

function parseHeader(content: string | null, header: string): string | null {
  if (!content) return null;
  const match = content.match(new RegExp(`^\\s*${header}:\\s*(.+)$`, "im"));
  return match?.[1]?.trim() ?? null;
}
