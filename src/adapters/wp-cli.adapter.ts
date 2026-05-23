import { execa } from "execa";
import { dirname } from "node:path";
import { validateWpCliArgs } from "../guards/command.guard.js";

export interface WpCliResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  parsed?: unknown;
}

export class WpCliAdapter {
  constructor(
    private readonly wpRoot: string,
    private readonly wpCliBin = process.env.WP_CLI_BIN ?? "wp",
    private readonly phpBin?: string | null,
    private readonly wpCliPhar?: string | null,
    private readonly phpIni?: string | null,
    private readonly mysqlSocket?: string | null,
  ) {}

  async run(args: string[], opts: { json?: boolean } = {}): Promise<WpCliResult> {
    const validation = validateWpCliArgs(args);
    if (!validation.allowed) {
      return {
        exitCode: 126,
        stdout: "",
        stderr: validation.reason ?? "WP-CLI command is not allowed",
      };
    }

    const finalArgs = [...args];
    if (opts.json && !finalArgs.some((arg) => arg.startsWith("--format="))) {
      finalArgs.push("--format=json");
    }

    const command = this.phpBin && this.wpCliPhar ? this.phpBin : this.wpCliBin;
    const commandArgs = this.phpBin && this.wpCliPhar
      ? [
          ...(this.phpIni ? ["-c", this.phpIni] : []),
          "-d", "error_reporting=24575",
          "-d", "memory_limit=512M",
          ...(this.mysqlSocket ? ["-d", `mysqli.default_socket=${this.mysqlSocket}`] : []),
          this.wpCliPhar,
          ...finalArgs,
        ]
      : finalArgs;

    const result = await execa(command, commandArgs, {
      cwd: this.wpRoot,
      reject: false,
      timeout: 30_000,
      env: this.phpBin
        ? { PATH: `${dirname(this.phpBin)}:${process.env.PATH ?? ""}` }
        : undefined,
    }).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : String(error);
      return {
        exitCode: 127,
        stdout: "",
        stderr: `WP-CLI binary not found or failed to start: ${message}`,
      };
    });

    let parsed: unknown;
    if (opts.json && result.exitCode === 0 && result.stdout.trim()) {
      try {
        parsed = JSON.parse(result.stdout);
      } catch {
        parsed = undefined;
      }
    }

    return {
      exitCode: result.exitCode ?? 127,
      stdout: result.stdout,
      stderr: result.stderr || `WP-CLI binary not found or failed to start: ${command}`,
      parsed,
    };
  }
}
