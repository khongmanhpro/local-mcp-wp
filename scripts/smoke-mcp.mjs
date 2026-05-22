#!/usr/bin/env node
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const requiredTools = [
  "ping_local_wp",
  "get_project_structure",
  "get_design_context",
  "read_theme_file",
  "write_theme_file",
  "prepare_edit_session",
  "finish_edit_session",
  "diagnose_wp_cli",
];

const client = new Client(
  { name: "local-wp-mcp-smoke", version: "0.1.0" },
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

  const tools = await client.listTools();
  const toolNames = new Set(tools.tools.map((tool) => tool.name));
  const missing = requiredTools.filter((name) => !toolNames.has(name));
  if (missing.length > 0) {
    throw new Error(`Missing required tools: ${missing.join(", ")}`);
  }

  const ping = await client.callTool({ name: "ping_local_wp", arguments: {} });
  const pingText = getText(ping);
  if (!pingText.includes('"status": "ready"')) {
    throw new Error(`ping_local_wp did not report ready: ${pingText}`);
  }

  const configSummary = await client.callTool({
    name: "get_wp_config_summary",
    arguments: {},
  });
  const configText = getText(configSummary);
  if (configText.includes("secret-password") || !configText.includes("[redacted]")) {
    throw new Error("wp-config summary did not redact credentials");
  }

  console.log(JSON.stringify({
    status: "ok",
    toolCount: tools.tools.length,
    checkedTools: requiredTools,
  }, null, 2));
} finally {
  await client.close();
}

function getText(result) {
  return result.content
    ?.filter((item) => item.type === "text")
    .map((item) => item.text)
    .join("\n") ?? "";
}
