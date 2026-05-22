import { describe, expect, it } from "vitest";
import { createPathGuard } from "../src/guards/path.guard.js";

const root = "/project";
const childTheme = "/project/app/public/wp-content/themes/workmanjsc-child";

describe("path guard", () => {
  it("allows files inside the child theme", () => {
    const guard = createPathGuard({ projectRoot: root, childThemePath: childTheme });

    expect(guard.resolveThemePath("style.css")).toBe(`${childTheme}/style.css`);
    expect(guard.resolveThemePath("inc/custom-shortcodes.php")).toBe(
      `${childTheme}/inc/custom-shortcodes.php`,
    );
  });

  it("blocks traversal outside the child theme", () => {
    const guard = createPathGuard({ projectRoot: root, childThemePath: childTheme });

    expect(() => guard.resolveThemePath("../flatsome/functions.php")).toThrow(
      /outside child theme/i,
    );
    expect(() => guard.resolveThemePath("/project/app/public/wp-config.php")).toThrow(
      /outside child theme/i,
    );
  });
});
