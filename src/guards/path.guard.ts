import { isAbsolute, relative, resolve } from "node:path";

export interface PathGuardOptions {
  projectRoot: string;
  childThemePath: string;
}

export interface PathGuard {
  resolveThemePath(inputPath: string): string;
  isInsideChildTheme(absolutePath: string): boolean;
}

export function createPathGuard(options: PathGuardOptions): PathGuard {
  const projectRoot = resolve(options.projectRoot);
  const childThemePath = resolve(options.childThemePath);

  function isInsideChildTheme(absolutePath: string): boolean {
    const rel = relative(childThemePath, resolve(absolutePath));
    return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
  }

  return {
    resolveThemePath(inputPath: string): string {
      const target = isAbsolute(inputPath)
        ? resolve(inputPath)
        : resolve(childThemePath, inputPath);

      if (!target.startsWith(projectRoot)) {
        throw new Error("Path is outside project root");
      }
      if (!isInsideChildTheme(target)) {
        throw new Error("Path is outside child theme");
      }
      return target;
    },
    isInsideChildTheme,
  };
}
