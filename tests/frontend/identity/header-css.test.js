// @vitest-environment node
//
// FE-01 / DSG-18 / DSG-22, checked on the stylesheet sources (jsdom loads no
// CSS; the same criteria were measured in headless Chrome at 1440, 992, 991
// and 375px for the package report):
//   - the navigation is the hidden full-screen panel the menu button opens,
//     at every width (owner decision 2026-10-01; no desktop row of tabs)
//   - the current page is underlined, the other links are not
//   - the strip is clear at the top and takes the page background once
//     scrolled; html scroll-padding-top is the header offset, 70px
//   - the frame is one box that never takes a pointer event
//   - every colour token is one of the six palette colours of the design
//     plan, and the design plan holds what FE-01 criterion 1 lists
import { describe, expect, it } from "vitest";
import { declared, read } from "../hero/support.js";
import { systemRule } from "../css/support.js";

const HEADER = read("src/header/header.module.css");
const TOKENS = read("src/styles/tokens.css");
const BASE = read("src/styles/base.css");
const DESKTOP = "(min-width: 992px)";
const PLAN = read("claudedocs/design/design-plan.md");

// Custom properties of one tokens.css rule, as written.
const tokens = (selector) => declared(TOKENS, selector);

// The values <html> computes per theme: the site's aliases over the design
// system's --c-* tokens (src/styles/cengo/parts/tokens.css).
const system = (selector) => systemRule("tokens", selector, "cengo.tokens");
const THEMES = {
  dark: { ...system(":root"), ...tokens(":root") },
};
THEMES.light = {
  ...THEMES.dark,
  ...system('[data-theme="light"]'),
  ...tokens('[data-theme="light"]'),
};
const resolve = (theme, value) => {
  const ref = /^var\((--[\w-]+)\)$/.exec(value);
  return ref ? resolve(theme, theme[ref[1]]) : value;
};
const long = (hex) =>
  hex.length === 4
    ? `#${[...hex.slice(1)].map((c) => c + c).join("")}`
    : hex.toLowerCase();
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(long(hex).slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const HEADER_JSX = read("src/header/index.jsx");

describe("navigation panel at every width (owner decision 2026-10-01)", () => {
  it("is a hidden full-screen panel that the menu button opens", () => {
    expect(declared(HEADER, ".siteNavigation")).toMatchObject({
      position: "fixed",
      inset: "0",
      visibility: "hidden",
    });
    expect(declared(HEADER, ".menuOpen")).toEqual({ visibility: "visible" });
    expect(declared(HEADER, ".menuButton")).toEqual({});
  });

  it("stays the panel from 992px: no row of tabs, the menu button stays", () => {
    expect(declared(HEADER, ".siteNavigation", DESKTOP)).toEqual({});
    expect(declared(HEADER, ".menuPanel", DESKTOP)).toEqual({});
    expect(declared(HEADER, ".menuButton", DESKTOP)).toEqual({});
    expect(declared(HEADER, ".menuList", DESKTOP)).toEqual({
      padding: "12vh calc(var(--frame-size) + var(--space-4)) 9rem 33.3333%",
    });
  });
});

describe("current page (DSG-18 criterion 4)", () => {
  // The menu links are the design system's .c-nav links (NavLink sets
  // aria-current="page" on the current one); the header sheet leaves their
  // decoration to the system.
  it("underlines the current link (2px), the others are plain", () => {
    expect(HEADER_JSX).toMatch(/<ul className=\{`c-nav /);
    expect(HEADER_JSX).toMatch(/<NavLink\b/);
    expect(declared(HEADER, ".navLink")).not.toHaveProperty("text-decoration");
    // Resting: the underline is there but transparent, so it does not show.
    expect(systemRule("nav", ".c-nav a")["text-decoration"]).toBe(
      "underline 2px transparent",
    );
    const current = systemRule("nav", ".c-nav a[aria-current]");
    expect(
      Number.parseFloat(current["text-decoration-thickness"]),
    ).toBeGreaterThanOrEqual(2);
    // The current underline is a real colour in both themes (>= 3:1).
    for (const [name, theme] of Object.entries(THEMES)) {
      const colour = resolve(theme, current["text-decoration-color"]);
      expect(colour, name).toMatch(/^#[0-9a-f]{3,6}$/i);
      expect(
        contrast(colour, resolve(theme, "var(--bg-color)")),
        name,
      ).toBeGreaterThanOrEqual(3);
    }
  });

  it("gives every header link and button a visible keyboard outline", () => {
    // Tabs: the brand, the language switcher, the theme toggle and the menu
    // button are .c-tab; the menu links .c-nav; the colophon links .c-link.
    expect(HEADER_JSX.match(/className=\{`c-tab /g)).toHaveLength(3);
    expect(read("src/components/langswitch/index.jsx")).toMatch(
      /className=\{`c-tab /,
    );
    expect(HEADER_JSX).toContain('className="menu_footer__privacy c-link');
    expect(read("src/components/SocialLinks.jsx")).toContain(
      'variant === "text" ? "c-link c-link--quiet"',
    );
    for (const [part, selector] of [
      ["nav", ".c-nav a:focus-visible"],
      ["text", ".c-link:focus-visible"],
    ]) {
      expect(systemRule(part, selector), selector).toMatchObject({
        outline: "2px solid var(--c-text)",
      });
    }
    // The tab's ring is drawn inside the tab in its text colour, so it has
    // to stand out from the tab's own fill, also while the menu is open.
    const tab = systemRule("nav", ".c-tab");
    const open = systemRule("nav", '.c-tab[aria-expanded="true"]');
    expect(systemRule("nav", ".c-tab:focus-visible").outline).toBe(
      "2px solid currentColor",
    );
    for (const [name, theme] of Object.entries(THEMES)) {
      for (const { color, background } of [tab, { ...tab, ...open }]) {
        expect(
          contrast(resolve(theme, color), resolve(theme, background)),
          `${name}: ${color} on ${background}`,
        ).toBeGreaterThanOrEqual(3);
      }
    }
    // Nothing in the header sheet takes the ring away again.
    expect(HEADER).not.toMatch(/outline:\s*(none|0)/);
  });
});

describe("strip and scroll padding (DSG-22)", () => {
  it("is clear at the top of the page and takes the page background once scrolled", () => {
    const strip = declared(HEADER, ".siteHeader");
    expect(strip).toMatchObject({
      position: "fixed",
      "z-index": "var(--z-header)",
    });
    expect(strip).not.toHaveProperty("background");
    expect(strip).not.toHaveProperty("background-color");
    expect(declared(HEADER, ".isScrolled")).toEqual({
      "background-color": "var(--bg-color)",
    });
  });

  it("pads html scrolling by the header offset, which is 70px", () => {
    expect(declared(BASE, "html")).toMatchObject({
      "scroll-padding-top": "var(--header-offset)",
    });
    const root = tokens(":root");
    const px = (value) => Number.parseInt(resolve(THEMES.dark, value), 10);
    expect(root["--header-offset"]).toBe(
      "calc(2 * var(--frame-size) + var(--header-height))",
    );
    expect(2 * px("var(--frame-size)") + px("var(--header-height)")).toBe(70);
  });

  it("clears the fixed header with the same tokens in the body padding", () => {
    expect(declared(BASE, "body").padding).toBe(
      "calc(var(--frame-size) + var(--header-height)) var(--frame-size) 0",
    );
  });
});

describe("page frame (signature element)", () => {
  it("is one fixed box whose border is the frame, above the header, click-through", () => {
    expect(declared(HEADER, ".frame")).toEqual({
      position: "fixed",
      inset: "0",
      "z-index": "var(--z-frame)",
      border: "var(--frame-size) solid var(--surface-color)",
      "pointer-events": "none",
    });
    expect(HEADER).not.toMatch(/\.frame(Top|Bottom|Left|Right)\b/);
  });
});

describe("palette (FE-01 design plan §3)", () => {
  const PALETTE = ["#0c0c0c", "#ffffff", "#000000", "#a3a3a3", "#595959"];
  it("maps every solid colour token of both themes to one of the five named colours", () => {
    for (const [name, theme] of Object.entries(THEMES)) {
      // The site's colour tokens as <html> computes them in this theme.
      const colours = Object.keys(tokens(":root"))
        .map((token) => [token, resolve(theme, `var(${token})`)])
        .filter(([, value]) => value.startsWith("#"));
      expect(colours.length, name).toBeGreaterThanOrEqual(4);
      for (const [token, value] of colours) {
        expect(PALETTE, `${name} ${token}`).toContain(long(value));
      }
    }
  });

  it("derives the hairline from the theme instead of adding greys", () => {
    expect(tokens(":root")["--border-color"]).toBe("var(--c-line)");
    expect(THEMES.dark["--c-line"]).toBe(
      "color-mix(in srgb, var(--c-text) 18%, var(--c-bg))",
    );
    // --c-text and --c-bg are the site's text and page colours.
    for (const theme of Object.values(THEMES)) {
      expect(resolve(theme, "var(--c-text)")).toBe(
        resolve(theme, "var(--text-color)"),
      );
      expect(long(resolve(theme, "var(--c-bg)"))).toBe(
        long(resolve(theme, "var(--bg-color)")),
      );
    }
    expect(tokens('[data-theme="light"]')).not.toHaveProperty("--border-color");
    expect(system('[data-theme="light"]')).not.toHaveProperty("--c-line");
  });

  it("names the five colours and the hairline rule in the design plan", () => {
    for (const hex of PALETTE) expect(PLAN.toLowerCase()).toContain(hex);
    expect(PLAN).toMatch(/color-mix\(in srgb, var\(--text-color\) 18%/);
  });
});

describe("design plan (FE-01 criterion 1)", () => {
  it("has type roles, two or more ASCII wireframes, principles, the signature and an owner approval line", () => {
    expect(PLAN).toMatch(/## 4\. Tipografi/);
    expect(PLAN).toMatch(/Marcellus/);
    expect(PLAN).toMatch(/Raleway/);
    // Fenced wireframes: header (desktop + mobile), hero, social strip.
    const fences = PLAN.match(/^```\s*$/gm) ?? [];
    expect(fences.length / 2).toBeGreaterThanOrEqual(2);
    expect(PLAN).toMatch(/### 6\.1 Header/);
    expect(PLAN).toMatch(/### 6\.2 Hero/);
    expect(PLAN).toMatch(/## 9\. İlkeler/);
    expect(PLAN).toMatch(/## 7\. İmza öğesi/);
    expect(PLAN).toMatch(/## 10\. Sahip onayı[\s\S]*- \[[ x]\] .*tarih/);
  });
});
