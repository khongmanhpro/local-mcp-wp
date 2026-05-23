import { existsSync, readFileSync, readdirSync } from "node:fs";
import { arch, homedir } from "node:os";
import { join, resolve } from "node:path";

// Local stores binaries under darwin-arm64 (Apple Silicon) or darwin-x86_64 (Intel)
const ARCH_SLUG = arch() === "arm64" ? "darwin-arm64" : "darwin-x86_64";

export interface LocalRuntimeDiscoveryOptions {
  projectRoot: string;
  appSupport?: string;
  appRoot?: string;
}

export interface LocalSiteMetadata {
  id: string;
  name: string;
  path: string;
  domain?: string;
  services?: Record<string, unknown>;
}

export interface LocalWpRuntime {
  site: LocalSiteMetadata | null;
  wpCliBin: string | null;
  wpCliPhar: string | null;
  phpBin: string | null;
  phpIni: string | null;
  mysqlPort: number | null;
  mysqlSocket: string | null;
}

export function discoverLocalWpRuntime(options: LocalRuntimeDiscoveryOptions): LocalWpRuntime {
  const appSupport = options.appSupport ?? join(homedir(), "Library/Application Support/Local");
  const appRoot = options.appRoot ?? "/Applications/Local.app";
  const site = findSiteMetadata(resolve(options.projectRoot), appSupport);

  return {
    site,
    wpCliBin: firstExisting([
      process.env.WP_CLI_BIN,
      join(appRoot, "Contents/Resources/extraResources/bin/wp-cli/posix/wp"),
    ]),
    wpCliPhar: firstExisting([
      process.env.WP_CLI_PHAR,
      join(appRoot, "Contents/Resources/extraResources/bin/wp-cli/wp-cli.phar"),
    ]),
    phpBin: firstExisting([
      process.env.LOCAL_WP_PHP_BIN,
      site ? findPhpBin(appSupport, getServiceVersion(site, "php")) : null,
      findNewestPhpBin(appSupport),
    ]),
    phpIni: firstExisting([
      process.env.LOCAL_WP_PHP_INI,
      site ? join(appSupport, "run", site.id, "conf/php/php.ini") : null,
    ]),
    mysqlPort: site ? getMysqlPort(site) : null,
    mysqlSocket: site ? firstExisting([join(appSupport, "run", site.id, "mysql/mysqld.sock")]) : null,
  };
}

function findSiteMetadata(projectRoot: string, appSupport: string): LocalSiteMetadata | null {
  const sitesPath = join(appSupport, "sites.json");
  if (!existsSync(sitesPath)) return null;

  const raw = JSON.parse(readFileSync(sitesPath, "utf8")) as Record<string, LocalSiteMetadata>;
  for (const site of Object.values(raw)) {
    const sitePath = site.path.replace(/^~(?=\/|$)/, homedir());
    if (resolve(sitePath) === projectRoot) {
      return sanitizeSiteMetadata({ ...site, path: sitePath });
    }
  }
  return null;
}

function sanitizeSiteMetadata(site: LocalSiteMetadata): LocalSiteMetadata {
  return {
    id: site.id,
    name: site.name,
    path: site.path,
    domain: site.domain,
    services: site.services,
  };
}

function findPhpBin(appSupport: string, version: string | null): string | null {
  if (!version) return null;
  const servicesPath = join(appSupport, "lightning-services");
  if (!existsSync(servicesPath)) return null;
  const match = readdirSync(servicesPath)
    .filter((name) => name.startsWith(`php-${version}`))
    .sort()
    .at(-1);
  return match ? firstExisting([join(servicesPath, match, `bin/${ARCH_SLUG}/bin/php`)]) : null;
}

function findNewestPhpBin(appSupport: string): string | null {
  const servicesPath = join(appSupport, "lightning-services");
  if (!existsSync(servicesPath)) return null;
  const matches = readdirSync(servicesPath)
    .filter((name) => name.startsWith("php-"))
    .sort()
    .reverse();
  return firstExisting(matches.map((name) => join(servicesPath, name, `bin/${ARCH_SLUG}/bin/php`)));
}

function getServiceVersion(site: LocalSiteMetadata, serviceName: string): string | null {
  const service = site.services?.[serviceName];
  if (!service || typeof service !== "object" || !("version" in service)) return null;
  const version = (service as { version?: unknown }).version;
  return typeof version === "string" ? version : null;
}

function getMysqlPort(site: LocalSiteMetadata): number | null {
  const mysql = site.services?.mysql;
  if (!mysql || typeof mysql !== "object") return null;
  const ports = (mysql as { ports?: { MYSQL?: unknown } }).ports?.MYSQL;
  return Array.isArray(ports) && typeof ports[0] === "number" ? ports[0] : null;
}

function firstExisting(paths: Array<string | null | undefined>): string | null {
  return paths.find((path) => path !== undefined && path !== null && existsSync(path)) ?? null;
}
