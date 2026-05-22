#!/usr/bin/env node
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const client = new Client(
  { name: "local-wp-mcp-wp-cli-smoke", version: "0.1.0" },
  { capabilities: {} },
);

const transport = new StdioClientTransport({
  command: "node",
  args: ["dist/index.js"],
  cwd: process.cwd(),
  stderr: "pipe",
  env: {
    ...process.env,
    LOG_LEVEL: "silent",
  },
});

try {
  await client.connect(transport);
  const result = parseJson(await client.callTool({
    name: "diagnose_wp_cli",
    arguments: {},
  }));

  if (result.probe?.exitCode !== 0) {
    throw new Error(`WP-CLI probe failed: ${JSON.stringify(result.probe, null, 2)}`);
  }

  const plugins = parseJson(await client.callTool({
    name: "wp_cli_local",
    arguments: { args: ["plugin", "list"], json: true },
  }));
  if (plugins.exitCode !== 0 || !Array.isArray(plugins.parsed)) {
    throw new Error(`wp_cli_local plugin list failed: ${JSON.stringify(plugins, null, 2)}`);
  }

  const posts = parseJson(await client.callTool({
    name: "list_posts",
    arguments: { postType: "page", limit: 5 },
  }));
  if (posts.exitCode !== 0 || !Array.isArray(posts.parsed)) {
    throw new Error(`list_posts failed: ${JSON.stringify(posts, null, 2)}`);
  }

  console.log(JSON.stringify({
    status: "ok",
    home: result.probe.stdout,
    pluginCount: plugins.parsed.length,
    samplePageCount: posts.parsed.length,
    wpCliBin: result.localRuntime?.wpCliBin,
    wpCliPhar: result.localRuntime?.wpCliPhar,
    phpBin: result.localRuntime?.phpBin,
    phpIni: result.localRuntime?.phpIni,
  }, null, 2));
} finally {
  await client.close();
}

function parseJson(result) {
  const text = result.content
    ?.filter((item) => item.type === "text")
    .map((item) => item.text)
    .join("\n") ?? "";
  return JSON.parse(text);
}
