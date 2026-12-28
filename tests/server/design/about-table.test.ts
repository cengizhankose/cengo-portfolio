/**
 * DSG-01: the About work-timeline table must not paint its cells white (the
 * old Bootstrap 5.3 --bs-body-bg fill). The table is no longer Bootstrap's
 * .table (the site's Bootstrap subset ships no table styles): it is laid out
 * by its own local class in about.module.css, with no cell fill and the
 * page's text colour. The computed-style half of the criterion (dark:
 * transparent cell + white text, light: black text) needs a real browser and
 * is checked on a local build; this guards the rules themselves.
 */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  declared as declaredJs,
  rules as rulesJs,
} from "../../frontend/css/support.js";

type Rule = {
  selector: string;
  selectors: string[];
  props: Record<string, string>;
};

// The shared JS helpers (tests/frontend/css/support.js), typed for this file.
const rules = rulesJs as (css: string) => Rule[];
const declared = declaredJs as (
  css: string,
  selector: string,
) => Record<string, string>;

const ROOT = join(import.meta.dir, "..", "..", "..");
const read = (...parts: string[]) => readFileSync(join(ROOT, ...parts), "utf8");
const css = read("src", "pages", "about", "about.module.css");
const about = read("src", "pages", "about", "index.jsx");
const subset = read("src", "styles", "bootstrap-subset.scss");

const timeline = rules(css).filter((rule) =>
  rule.selectors.some((selector) => selector.startsWith(".timeline")),
);

describe("About timeline table (DSG-01)", () => {
  test("no cell background, the cells on the theme's text and hairline colours", () => {
    expect(timeline.length).toBeGreaterThan(0);
    for (const rule of timeline) {
      expect(rule.props).not.toHaveProperty("background");
      expect(rule.props).not.toHaveProperty("background-color");
      expect(Object.values(rule.props).join(" ")).not.toContain("!important");
    }
    // The role row sets no colour: it inherits the body's --text-color.
    for (const rule of timeline.filter(
      (rule) => !rule.selector.includes(".outcome"),
    )) {
      expect(rule.props).not.toHaveProperty("color");
    }
    expect(declared(read("src", "styles", "base.css"), "body").color).toBe(
      "var(--text-color)",
    );
    const outcome = declared(css, ".timeline .outcome > td");
    expect(outcome.color).toBe("var(--text-muted)");
    expect(outcome["border-bottom"]).toBe("1px solid var(--border-color)");
  });

  test("no Bootstrap table styles that could bring the white cell fill back", () => {
    expect(css).not.toMatch(/\.table\b/);
    expect(subset).not.toMatch(/bootstrap\/scss\/tables/);
  });

  test("the rule is scoped to the page that renders the table", () => {
    expect(about).toContain("<table className={styles.timeline}>");
    expect(about).not.toMatch(/<table className=\{`table\b/);
  });
});
