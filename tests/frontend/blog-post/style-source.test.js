// @vitest-environment node
// What src/pages/blog/style.css must keep (jsdom loads no stylesheet, so the
// rules that matter for layout shift are checked in the source):
//   PERF-16  the post container and so the skeleton are one screen high, the
//            skeleton only animates opacity and stops for reduced motion;
//   FE-34    the cover keeps its 1200x630 ratio;
//   no rule for the old loading placeholder is left behind.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BASE_CSS } from "../css-arch/global-css.js";
import { declared, read, rules, systemRule } from "../css/support.js";

const css = readFileSync(
  join(process.cwd(), "src/pages/blog/style.css"),
  "utf8",
);
const rule = (selector) => {
  const start = css.indexOf(`${selector} {`);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf("}", start));
};

describe("blog stylesheet", () => {
  it("the post container is at least one screen high (vh fallback, then svh)", () => {
    const block = rule(".blog-post-container");
    expect(block).toMatch(/min-height:\s*100vh;\s*min-height:\s*100svh;/);
  });

  it("the skeleton animates opacity only and is still for prefers-reduced-motion", () => {
    // The bars are the design system's .c-skeleton; the blog's own rules
    // only size them and add no motion of their own.
    expect(read("src/pages/blog/Skeleton.jsx")).toContain(
      "className={`c-skeleton blog-skeleton__bar ${className}`}",
    );
    for (const rule of rules(css)) {
      if (!rule.selector.includes("blog-skeleton")) continue;
      for (const prop of ["animation", "transition", "transform"]) {
        expect(rule.props, rule.selector).not.toHaveProperty(prop);
      }
    }
    const skeleton = systemRule("feedback", ".c-skeleton");
    const name = skeleton.animation.split(" ")[0];
    expect(name).toBe("c-pulse");
    const keyframes = read("src/styles/cengo/parts/feedback.css").match(
      new RegExp(`@keyframes ${name}\\s*\\{((?:[^{}]*\\{[^}]*\\})*)\\s*\\}`),
    );
    expect(keyframes, `@keyframes ${name}`).not.toBeNull();
    const props = [...keyframes[1].matchAll(/([\w-]+)\s*:/g)].map(
      (match) => match[1],
    );
    expect(props.length).toBeGreaterThan(0);
    expect(new Set(props)).toEqual(new Set(["opacity"]));
    // Reduced motion: base.css stops every animation after one 0.01ms run.
    // Its !important declarations sit in the earlier `base` layer, and an
    // important declaration in an earlier layer beats the system's normal
    // one in `cengo` (src/styles/layers.css).
    const reduced = declared(BASE_CSS, "*", [
      "@media (prefers-reduced-motion: reduce)",
    ]);
    expect(reduced["animation-duration"]).toBe("0.01ms !important");
    expect(reduced["animation-iteration-count"]).toBe("1 !important");
    expect(read("src/styles/layers.css")).toContain(
      "@layer vendor, tokens, base, cengo;",
    );
  });

  it("covers keep the 1200x630 ratio", () => {
    expect(rule(".blog-post-cover")).toMatch(/aspect-ratio:\s*1200 \/ 630/);
  });

  it("the old loading placeholder is gone", () => {
    expect(css).not.toContain(".blog-loading");
  });

  it("uses theme tokens for the new blocks (no hard-coded colours)", () => {
    const newBlocks = css.slice(
      css.indexOf(".post-footer {"),
      css.indexOf("/* Markdown styling */"),
    );
    expect(newBlocks).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgb\(|hsl\(/);
  });
});
