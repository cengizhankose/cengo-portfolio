// @vitest-environment node
//
// MKT-15 criterion: the timeline text keeps a contrast of at least 4.5:1 in
// the dark theme (and the light one). jsdom computes no cascade, so this reads
// the theme tokens (the site's aliases in src/styles/tokens.css, resolved to
// the design system's --c-* values in src/styles/cengo/parts/tokens.css), the
// colours the page's rules and the system's rules use, and checks the ratios
// with the WCAG formula. The computed-style half (real rendering, axe
// color-contrast) is checked in a real browser and recorded in the package
// report.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BASE_CSS, GLOBAL_CSS } from "../css-arch/global-css.js";
import { declared, rules, systemRule } from "../css/support.js";

const ROOT = process.cwd();
const read = (file) => readFileSync(join(ROOT, file), "utf8");
const INDEX = GLOBAL_CSS;
const ABOUT = read("src/pages/about/about.module.css");
const ABOUT_JSX = read("src/pages/about/index.jsx");

function luminance(hex) {
  const full =
    hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join("")}` : hex;
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

// [name, the site's theme block, the system's theme block]; the light blocks
// only override, so each theme is :root plus its own block.
const THEMES = [
  ["dark", null, null],
  ["light", '[data-theme="light"]', '[data-theme="light"]'],
];

const themeTokens = (siteBlock, systemBlock) => ({
  site: {
    ...declared(INDEX, ":root"),
    ...(siteBlock ? declared(INDEX, siteBlock) : {}),
  },
  system: {
    ...systemRule("tokens", ":root", "cengo.tokens"),
    ...(systemBlock ? systemRule("tokens", systemBlock, "cengo.tokens") : {}),
  },
});

// `var(--name)` -> a hex colour in that theme, following aliases through the
// rule's own custom properties (`local`), the site's tokens, then the
// system's.
const resolver =
  ({ site, system }) =>
  (value, local = {}) => {
    let current = value;
    for (let step = 0; step < 8; step += 1) {
      if (/^#[0-9a-f]{3,8}$/i.test(current)) return current;
      const name = current.match(/^var\((--[\w-]+)\)$/)?.[1];
      expect(name, `${value} resolves to a colour`).toBeTruthy();
      current = local[name] ?? site[name] ?? system[name];
      expect(current, `${name} is defined`).toBeDefined();
    }
    throw new Error(`${value} does not resolve to a colour`);
  };

describe.each(THEMES)(
  "%s theme text colours on the About page",
  (_name, siteBlock, systemBlock) => {
    const tokens = themeTokens(siteBlock, systemBlock);
    const resolve = resolver(tokens);
    const bg = resolve("var(--bg-color)");

    it("keeps the timeline rows and their outcomes at 4.5:1 or better", () => {
      // DSG-01: no cell fill anywhere in the timeline (the table is not
      // Bootstrap's .table, so no white --bs-body-bg either).
      expect(ABOUT_JSX).toContain("<table className={styles.timeline}>");
      const timeline = rules(ABOUT).filter((rule) =>
        rule.selectors.some((selector) => selector.startsWith(".timeline")),
      );
      expect(timeline.length).toBeGreaterThan(0);
      for (const rule of timeline) {
        expect(rule.props, rule.selector).not.toHaveProperty("background");
        expect(rule.props, rule.selector).not.toHaveProperty(
          "background-color",
        );
      }
      // Role row: no colour of its own, so the cells inherit the body text
      // colour, on the page background.
      for (const rule of timeline.filter(
        (rule) => !rule.selector.includes(".outcome"),
      )) {
        expect(rule.props, rule.selector).not.toHaveProperty("color");
      }
      const body = declared(BASE_CSS, "body");
      expect(body.color).toBe("var(--text-color)");
      expect(body["background-color"]).toBe("var(--bg-color)");
      expect(contrast(resolve(body.color), bg)).toBeGreaterThanOrEqual(4.5);
      // Outcome row: the muted token.
      const outcome = declared(ABOUT, ".timeline .outcome > td");
      expect(outcome.color).toBe("var(--text-muted)");
      expect(contrast(resolve(outcome.color), bg)).toBeGreaterThanOrEqual(4.5);
    });

    it.each([
      [".skillGroupName", () => declared(ABOUT, ".skillGroupName").color],
      [".ventureText", () => declared(ABOUT, ".ventureText").color],
      [
        ".proofLabel",
        () =>
          declared(
            read("src/components/proofstrip/proofstrip.module.css"),
            ".proofLabel",
          ).color,
      ],
      // A reference's name, role and company: the system's quote caption.
      [
        ".c-quote figcaption",
        () => systemRule("display", ".c-quote figcaption").color,
      ],
    ])("keeps %s: secondary text on the muted token", (_rule, colour) => {
      const color = colour();
      expect(["var(--text-muted)", "var(--c-muted)"]).toContain(color);
      expect(resolve(color)).toBe(resolve("var(--text-muted)"));
      expect(contrast(resolve(color), bg)).toBeGreaterThanOrEqual(4.5);
    });

    it("keeps the call to action button legible, resting, hovered and focused", () => {
      // The button is the system's primary button; the page adds spacing
      // only, no colour.
      expect(ABOUT_JSX).toContain(
        "className={`c-btn c-btn--primary c-btn--lg ${styles.ctaButton}`}",
      );
      const own = declared(ABOUT, ".ctaButton");
      for (const prop of ["color", "background", "background-color"]) {
        expect(own).not.toHaveProperty(prop);
      }
      const button = {
        ...systemRule("button", ".c-btn"),
        ...systemRule("button", ".c-btn--primary"),
      };
      expect(systemRule("button", ".c-btn--lg")).not.toHaveProperty("--_fg");
      // Resting: --_fg text on the --_bg fill.
      expect(button.background).toBe("var(--_bg)");
      expect(button.color).toBe("var(--_fg)");
      expect(
        contrast(resolve(button.color, button), resolve("var(--_bg)", button)),
      ).toBeGreaterThanOrEqual(4.5);
      // Hovered: the ink fill rises (::before, --_fill) under --_on text.
      const hover = systemRule("button", ".c-btn:hover");
      expect(systemRule("button", ".c-btn:hover::before").transform).toBe(
        "none",
      );
      const fill = systemRule("button", ".c-btn::before").background;
      expect(
        contrast(resolve(hover.color, button), resolve(fill, button)),
      ).toBeGreaterThanOrEqual(4.5);
      // Focused: the resting colours stay, with an outline in the text
      // colour around them.
      const focus = systemRule("button", ".c-btn:focus-visible");
      expect(focus).not.toHaveProperty("color");
      const [width, style, ring] = focus.outline.split(" ");
      expect(width).toBe("2px");
      expect(style).toBe("solid");
      expect(contrast(resolve(ring, button), bg)).toBeGreaterThanOrEqual(4.5);
    });
  },
);
