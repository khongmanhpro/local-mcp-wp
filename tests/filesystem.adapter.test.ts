import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPathGuard } from "../src/guards/path.guard.js";
import { FilesystemAdapter } from "../src/adapters/filesystem.adapter.js";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "local-wp-mcp-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("filesystem adapter", () => {
  it("backs up an existing child theme file before writing", async () => {
    const childThemePath = join(dir, "app/public/wp-content/themes/workmanjsc-child");
    const filePath = join(childThemePath, "style.css");
    await mkdir(childThemePath, { recursive: true });
    await writeFile(filePath, "old css");

    const guard = createPathGuard({ projectRoot: dir, childThemePath });
    const fsAdapter = new FilesystemAdapter({
      projectRoot: dir,
      backupRoot: join(dir, ".mcp-backups"),
      guard,
    });

    const result = await fsAdapter.writeThemeFile("style.css", "new css");

    await expect(readFile(filePath, "utf8")).resolves.toBe("new css");
    await expect(readFile(result.backupPath, "utf8")).resolves.toBe("old css");
  });

  it("patches a child theme file and stores a backup", async () => {
    const childThemePath = join(dir, "app/public/wp-content/themes/workmanjsc-child");
    const filePath = join(childThemePath, "style.css");
    await mkdir(childThemePath, { recursive: true });
    await writeFile(filePath, "body { color: red; }\n");

    const guard = createPathGuard({ projectRoot: dir, childThemePath });
    const fsAdapter = new FilesystemAdapter({
      projectRoot: dir,
      backupRoot: join(dir, ".mcp-backups"),
      guard,
    });

    const result = await fsAdapter.patchThemeFile("style.css", "color: red", "color: blue");

    expect(result.replacements).toBe(1);
    await expect(readFile(filePath, "utf8")).resolves.toContain("color: blue");
    await expect(readFile(result.backupPath, "utf8")).resolves.toContain("color: red");
  });

  it("restores a child theme file from a managed backup", async () => {
    const childThemePath = join(dir, "app/public/wp-content/themes/workmanjsc-child");
    const filePath = join(childThemePath, "style.css");
    await mkdir(childThemePath, { recursive: true });
    await writeFile(filePath, "old css");

    const guard = createPathGuard({ projectRoot: dir, childThemePath });
    const fsAdapter = new FilesystemAdapter({
      projectRoot: dir,
      backupRoot: join(dir, ".mcp-backups"),
      guard,
    });
    const writeResult = await fsAdapter.writeThemeFile("style.css", "new css");

    const restoreResult = await fsAdapter.restoreThemeBackup(writeResult.backupPath!, "style.css");

    expect(restoreResult.restoredPath).toBe(filePath);
    await expect(readFile(filePath, "utf8")).resolves.toBe("old css");
  });

  it("creates an edit session snapshot and reports changed files", async () => {
    const childThemePath = join(dir, "app/public/wp-content/themes/workmanjsc-child");
    await mkdir(join(childThemePath, "inc"), { recursive: true });
    await writeFile(join(childThemePath, "style.css"), "old css");
    await writeFile(join(childThemePath, "inc/custom.php"), "<?php echo 'old';");

    const guard = createPathGuard({ projectRoot: dir, childThemePath });
    const fsAdapter = new FilesystemAdapter({
      projectRoot: dir,
      backupRoot: join(dir, ".mcp-backups"),
      guard,
    });

    const session = await fsAdapter.prepareEditSession("change style");
    await writeFile(join(childThemePath, "style.css"), "new css");
    await writeFile(join(childThemePath, "new-file.css"), ".new {}");

    const finished = await fsAdapter.finishEditSession(session.sessionId);

    expect(session.filesBackedUp).toBe(2);
    expect(finished.changedFiles).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ relativePath: "style.css", status: "modified" }),
        expect.objectContaining({ relativePath: "new-file.css", status: "added" }),
      ]),
    );
  });
});
