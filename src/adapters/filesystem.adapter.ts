import { constants } from "node:fs";
import { access, copyFile, mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { createHash } from "node:crypto";
import { execa } from "execa";
import type { PathGuard } from "../guards/path.guard.js";

export interface FilesystemAdapterOptions {
  projectRoot: string;
  backupRoot: string;
  guard: PathGuard;
}

export interface ThemeWriteResult {
  path: string;
  backupPath: string | null;
  bytesWritten: number;
}

export interface ThemePatchResult {
  path: string;
  backupPath: string;
  replacements: number;
}

export interface RestoreResult {
  backupPath: string;
  restoredPath: string;
}

export interface EditSession {
  sessionId: string;
  sessionRoot: string;
  manifestPath: string;
  filesBackedUp: number;
  note: string | null;
}

export interface EditSessionFinish {
  sessionId: string;
  changedFiles: Array<{
    relativePath: string;
    status: "added" | "modified" | "deleted";
  }>;
}

interface SessionManifest {
  sessionId: string;
  createdAt: string;
  note: string | null;
  files: Array<{ relativePath: string; sha256: string }>;
}

export class FilesystemAdapter {
  constructor(private readonly options: FilesystemAdapterOptions) {}

  async exists(path: string): Promise<boolean> {
    try {
      await access(path, constants.F_OK);
      return true;
    } catch {
      return false;
    }
  }

  async isDirectory(path: string): Promise<boolean> {
    try {
      return (await stat(path)).isDirectory();
    } catch {
      return false;
    }
  }

  async listDirectories(path: string): Promise<string[]> {
    try {
      const entries = await readdir(path, { withFileTypes: true });
      return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
    } catch {
      return [];
    }
  }

  async readThemeFile(relativePath: string, maxBytes: number): Promise<{
    path: string;
    content: string;
    truncated: boolean;
    bytes: number;
  }> {
    const path = this.options.guard.resolveThemePath(relativePath);
    const data = await readFile(path);
    const truncated = data.byteLength > maxBytes;
    return {
      path,
      content: data.subarray(0, maxBytes).toString("utf8"),
      truncated,
      bytes: data.byteLength,
    };
  }

  async writeThemeFile(relativePath: string, content: string): Promise<ThemeWriteResult> {
    const path = this.options.guard.resolveThemePath(relativePath);
    const backupPath = await this.backupIfExists(path);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content, "utf8");
    return {
      path,
      backupPath,
      bytesWritten: Buffer.byteLength(content, "utf8"),
    };
  }

  async backupThemeFile(relativePath: string): Promise<{ path: string; backupPath: string }> {
    const path = this.options.guard.resolveThemePath(relativePath);
    const backupPath = await this.backupIfExists(path);
    if (!backupPath) {
      throw new Error("Cannot backup a file that does not exist");
    }
    return { path, backupPath };
  }

  async patchThemeFile(
    relativePath: string,
    search: string,
    replacement: string,
  ): Promise<ThemePatchResult> {
    if (search.length === 0) {
      throw new Error("Search text cannot be empty");
    }

    const path = this.options.guard.resolveThemePath(relativePath);
    const current = await readFile(path, "utf8");
    const replacements = countOccurrences(current, search);
    if (replacements === 0) {
      throw new Error("Search text was not found in file");
    }

    const backupPath = await this.backupThemeFile(relativePath).then((result) => result.backupPath);
    await writeFile(path, current.split(search).join(replacement), "utf8");
    return { path, backupPath, replacements };
  }

  async listBackups(): Promise<Array<{ path: string; relativePath: string }>> {
    if (!(await this.isDirectory(this.options.backupRoot))) {
      return [];
    }

    const paths = await walkFiles(this.options.backupRoot);
    return paths
      .map((path) => ({
        path,
        relativePath: relative(this.options.backupRoot, path),
      }))
      .sort((a, b) => b.relativePath.localeCompare(a.relativePath));
  }

  async restoreThemeBackup(backupPath: string, targetRelativePath: string): Promise<RestoreResult> {
    const backup = this.resolveBackupPath(backupPath);
    const restoredPath = this.options.guard.resolveThemePath(targetRelativePath);
    await mkdir(dirname(restoredPath), { recursive: true });
    await copyFile(backup, restoredPath);
    return { backupPath: backup, restoredPath };
  }

  async prepareEditSession(note?: string): Promise<EditSession> {
    const sessionId = `session-${timestamp()}`;
    const sessionRoot = join(this.options.backupRoot, "sessions", sessionId);
    const snapshotRoot = join(sessionRoot, "child-theme");
    const themeRoot = this.options.guard.resolveThemePath(".");
    const files = await walkFiles(themeRoot);
    const manifestFiles: SessionManifest["files"] = [];

    for (const path of files) {
      if (!isSnapshotCandidate(path)) continue;
      const relativePath = relative(themeRoot, path);
      const snapshotPath = join(snapshotRoot, relativePath);
      const content = await readFile(path);
      await mkdir(dirname(snapshotPath), { recursive: true });
      await writeFile(snapshotPath, content);
      manifestFiles.push({
        relativePath,
        sha256: sha256(content),
      });
    }

    const manifest: SessionManifest = {
      sessionId,
      createdAt: new Date().toISOString(),
      note: note ?? null,
      files: manifestFiles.sort((a, b) => a.relativePath.localeCompare(b.relativePath)),
    };
    const manifestPath = join(sessionRoot, "manifest.json");
    await mkdir(sessionRoot, { recursive: true });
    await writeFile(manifestPath, JSON.stringify(manifest, null, 2), "utf8");

    return {
      sessionId,
      sessionRoot,
      manifestPath,
      filesBackedUp: manifest.files.length,
      note: manifest.note,
    };
  }

  async finishEditSession(sessionId: string): Promise<EditSessionFinish> {
    if (!/^session-\d{8}-\d{6}$/.test(sessionId)) {
      throw new Error("Invalid edit session id");
    }

    const sessionRoot = join(this.options.backupRoot, "sessions", sessionId);
    const manifestPath = join(sessionRoot, "manifest.json");
    const manifest = JSON.parse(await readFile(manifestPath, "utf8")) as SessionManifest;
    const themeRoot = this.options.guard.resolveThemePath(".");
    const previous = new Map(manifest.files.map((file) => [file.relativePath, file.sha256]));
    const currentFiles = (await walkFiles(themeRoot)).filter(isSnapshotCandidate);
    const current = new Map<string, string>();

    for (const path of currentFiles) {
      const content = await readFile(path);
      current.set(relative(themeRoot, path), sha256(content));
    }

    const changedFiles: EditSessionFinish["changedFiles"] = [];
    for (const [relativePath, previousHash] of previous) {
      const currentHash = current.get(relativePath);
      if (!currentHash) {
        changedFiles.push({ relativePath, status: "deleted" });
      } else if (currentHash !== previousHash) {
        changedFiles.push({ relativePath, status: "modified" });
      }
    }

    for (const relativePath of current.keys()) {
      if (!previous.has(relativePath)) {
        changedFiles.push({ relativePath, status: "added" });
      }
    }

    return {
      sessionId,
      changedFiles: changedFiles.sort((a, b) => a.relativePath.localeCompare(b.relativePath)),
    };
  }

  async searchSiteFiles(query: string, scopePath: string, maxResults: number): Promise<string[]> {
    const result = await execa("rg", [
      "--line-number",
      "--fixed-strings",
      "--glob",
      "!uploads/**",
      "--glob",
      "!cache/**",
      "--glob",
      "!updraft/**",
      query,
      scopePath,
    ], {
      reject: false,
    });

    if (result.exitCode !== 0 && result.stdout.trim() === "") {
      return [];
    }
    return result.stdout.split("\n").filter(Boolean).slice(0, maxResults);
  }

  private async backupIfExists(path: string): Promise<string | null> {
    if (!(await this.exists(path))) {
      return null;
    }

    const relativePath = relative(this.options.projectRoot, path);
    const stamp = timestamp();
    const backupPath = join(this.options.backupRoot, stamp, relativePath);
    await mkdir(dirname(backupPath), { recursive: true });
    await copyFile(path, backupPath);
    return backupPath;
  }

  private resolveBackupPath(inputPath: string): string {
    const backupRoot = resolve(this.options.backupRoot);
    const backup = isAbsolute(inputPath) ? resolve(inputPath) : resolve(backupRoot, inputPath);
    const rel = relative(backupRoot, backup);
    if (rel.startsWith("..") || isAbsolute(rel)) {
      throw new Error("Backup path is outside managed backup root");
    }
    return backup;
  }
}

function timestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    "-",
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join("");
}

function countOccurrences(value: string, search: string): number {
  return value.split(search).length - 1;
}

async function walkFiles(root: string): Promise<string[]> {
  const entries = await readdir(root, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const path = join(root, entry.name);
      if (entry.isDirectory()) return walkFiles(path);
      if (entry.isFile()) return [path];
      return [];
    }),
  );
  return files.flat();
}

function sha256(data: Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

function isSnapshotCandidate(path: string): boolean {
  return /\.(css|js|json|php|txt|md|html|xml|scss|less)$/i.test(path);
}
