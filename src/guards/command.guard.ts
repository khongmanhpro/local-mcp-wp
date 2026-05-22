export interface CommandValidation {
  allowed: boolean;
  reason?: string;
}

const allowedCommands = new Set([
  "plugin list",
  "theme list",
  "option get",
  "post list",
  "wc product",
  "cache flush",
  "rewrite flush",
]);

const blockedRoots = new Set([
  "db",
  "eval",
  "eval-file",
  "media",
  "package",
  "plugin",
  "search-replace",
  "site",
  "user",
]);

export function validateWpCliArgs(args: string[]): CommandValidation {
  if (args.length < 2) {
    return { allowed: false, reason: "WP-CLI command must include at least two arguments" };
  }

  const [root, subcommand] = args;
  const signature = root === "wc" && subcommand === "product"
    ? `${root} ${subcommand}`
    : `${root} ${subcommand}`;

  if (allowedCommands.has(signature)) {
    return { allowed: true };
  }

  if (root && blockedRoots.has(root)) {
    return { allowed: false, reason: `Command '${signature}' is not in the MVP allowlist` };
  }

  return { allowed: false, reason: `Command '${signature}' is not allowed` };
}
