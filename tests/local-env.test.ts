import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { discoverLocalWpRuntime } from "../src/adapters/local-runtime.adapter.js";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "local-wp-runtime-"));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("Local WP runtime discovery", () => {
  it("finds site metadata and service binaries from Local files", async () => {
    const appSupport = join(dir, "Local");
    const appRoot = join(dir, "Local.app");
    const projectRoot = join(dir, "Local Sites/workmanksc");
    const wpBin = join(appRoot, "Contents/Resources/extraResources/bin/wp-cli/posix/wp");
    const wpCliPhar = join(appRoot, "Contents/Resources/extraResources/bin/wp-cli/wp-cli.phar");
    const phpBin = join(appSupport, "lightning-services/php-8.5.3+1/bin/darwin-arm64/bin/php");
    const phpIni = join(appSupport, "run/abc/conf/php/php.ini");
    await mkdir(join(appSupport, "lightning-services/php-8.5.3+1/bin/darwin-arm64/bin"), {
      recursive: true,
    });
    await mkdir(join(appRoot, "Contents/Resources/extraResources/bin/wp-cli/posix"), {
      recursive: true,
    });
    await writeFile(wpBin, "");
    await writeFile(wpCliPhar, "");
    await mkdir(join(appSupport, "run/abc/conf/php"), { recursive: true });
    await writeFile(phpIni, "");
    await writeFile(phpBin, "");
    await writeFile(
      join(appSupport, "sites.json"),
      JSON.stringify({
        abc: {
          id: "abc",
          name: "workmanksc",
          path: projectRoot,
          domain: "workmanksc.local",
          services: {
            php: { version: "8.5.3" },
            mysql: { ports: { MYSQL: [10003] } },
          },
        },
      }),
    );

    const runtime = discoverLocalWpRuntime({ projectRoot, appSupport, appRoot });

    expect(runtime.site?.name).toBe("workmanksc");
    expect(JSON.stringify(runtime.site)).not.toContain("root");
    expect(runtime.wpCliBin).toBe(wpBin);
    expect(runtime.wpCliPhar).toBe(wpCliPhar);
    expect(runtime.phpBin).toBe(phpBin);
    expect(runtime.phpIni).toBe(phpIni);
    expect(runtime.mysqlPort).toBe(10003);
  });
});
