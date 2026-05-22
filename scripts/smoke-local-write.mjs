#!/usr/bin/env node
import { unlink } from "node:fs/promises";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const testPath = "mcp-smoke-test.txt";
const projectRoot = process.env.LOCAL_WP_PROJECT_ROOT ?? "/Users/khongmanh/Local Sites/workmanksc";
const absoluteTestPath = join(
  projectRoot,
  "app/public/wp-content/themes/workmanjsc-child",
  testPath,
);

const client = new Client(
  { name: "local-wp-mcp-write-smoke", version: "0.1.0" },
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

  const session = parseJson(await client.callTool({
    name: "prepare_edit_session",
    arguments: { note: "write smoke test" },
  }));

  await client.callTool({
    name: "write_theme_file",
    arguments: {
      path: testPath,
      content: "mcp smoke baseline\n",
    },
  });

  const firstRead = parseJson(await client.callTool({
    name: "read_theme_file",
    arguments: { path: testPath },
  }));
  if (!firstRead.content.includes("baseline")) {
    throw new Error("read_theme_file did not return written baseline content");
  }

  const patch = parseJson(await client.callTool({
    name: "patch_theme_file",
    arguments: {
      path: testPath,
      search: "baseline",
      replacement: "patched",
    },
  }));
  if (patch.replacements !== 1 || !patch.backupPath) {
    throw new Error("patch_theme_file did not report one replacement with backup");
  }

  const secondRead = parseJson(await client.callTool({
    name: "read_theme_file",
    arguments: { path: testPath },
  }));
  if (!secondRead.content.includes("patched")) {
    throw new Error("read_theme_file did not return patched content");
  }

  const finished = parseJson(await client.callTool({
    name: "finish_edit_session",
    arguments: { sessionId: session.sessionId },
  }));
  const changed = finished.changedFiles.some(
    (file) => file.relativePath === testPath && file.status === "added",
  );
  if (!changed) {
    throw new Error("finish_edit_session did not report the smoke file as added");
  }

  await unlink(absoluteTestPath).catch(() => {});

  console.log(JSON.stringify({
    status: "ok",
    sessionId: session.sessionId,
    testPath,
    backupPath: patch.backupPath,
    changedFiles: finished.changedFiles,
    cleanedUp: true,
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
