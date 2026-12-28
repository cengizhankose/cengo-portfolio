// Visible hover states and the clickable blog card (DSG-27), inline code on
// the monochrome system (DSG-26). The stylesheet checks are source checks
// (jsdom has no cascade or layout); the card markup is rendered. The computed
// criteria (force :hover, elementFromPoint, outline on Tab, code colour)
// were measured in headless Chrome, see the package report.
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST_EN, POST_TR, json, renderBlog } from "../blog/support.jsx";
import { declared, read, stylesheets, systemRule } from "./support.js";
import { GLOBAL_CSS } from "../css-arch/global-css.js";

const INDEX = GLOBAL_CSS;
const BLOG = read("src/pages/blog/style.css");
// The vendored design system the site imports (src/index.css): its
// components sit in @layer cengo.components.
const dsRule = (part, selector) => systemRule(part, selector);

// --- tokens and contrast --------------------------------------------------

function tokens(selector) {
  return Object.fromEntries(
    Object.entries(declared(INDEX, selector)).filter(([key]) =>
      key.startsWith("--"),
    ),
  );
}
// The site's tokens alias the system's --c-* values; resolve them through
// the vendored tokens (dark on :root, light on [data-theme="light"]).
const dsTokens = (selector) => systemRule("tokens", selector, "cengo.tokens");
const DARK = {
  ...dsTokens(":root"),
  ...tokens(":root"),
};
const LIGHT = {
  ...DARK,
  ...dsTokens('[data-theme="light"]'),
  ...tokens('[data-theme="light"]'),
};

function luminance(hex) {
  const full =
    hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join("")}` : hex;
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(full.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const token = (theme, value) => {
  const resolved = theme[/^var\((--[\w-]+)\)$/.exec(value)[1]];
  return resolved.startsWith("var(") ? token(theme, resolved) : resolved;
};

describe("inline code (DSG-26)", () => {
  const inline = declared(BLOG, ".markdown-body code");
  const block = declared(BLOG, ".markdown-body pre code");

  it("is the text colour inside a hairline --border-color edge", () => {
    expect(inline).toMatchObject({
      color: "var(--text-color)",
      border: "1px solid var(--border-color)",
    });
    // FE-01: one declaration, the system's hairline (18% of the text colour
    // over the page), which follows data-theme by itself.
    expect(DARK["--border-color"]).toBe("var(--c-line)");
    expect(DARK["--c-line"]).toBe(
      "color-mix(in srgb, var(--c-text) 18%, var(--c-bg))",
    );
    expect(tokens('[data-theme="light"]')).not.toHaveProperty("--border-color");
  });

  it("reads at >= 4.5:1 on its own background in both themes", () => {
    for (const theme of [DARK, LIGHT]) {
      expect(
        contrast(token(theme, inline.color), token(theme, inline.background)),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("drops the edge and the colour inside code blocks", () => {
    expect(block).toMatchObject({ border: "0", color: "inherit" });
  });

  it("leaves Bootstrap's pink nowhere: code inherits its colour globally", () => {
    expect(declared(INDEX, "code").color).toBe("inherit");
    for (const file of stylesheets()) {
      expect(read(file), file).not.toMatch(/#d63384|214,\s*51,\s*132/i);
    }
  });
});

// --- hover ----------------------------------------------------------------

describe("hover changes something visible (DSG-27)", () => {
  it("underlines (or thickens) every plain link on hover", () => {
    expect(declared(INDEX, "a")).toMatchObject({
      color: "var(--text-color)",
      "text-underline-offset": "3px",
    });
    expect(declared(INDEX, "a:hover")).toMatchObject({
      "text-decoration-line": "underline",
      "text-decoration-thickness": "2px",
    });
  });

  // [resting rule, hover rule, stylesheet rules]: the hover rule sets
  // text-decoration(-line/-thickness/-color) or opacity to something the
  // resting rule does not have. The header tabs, the menu links, text links
  // and card titles are the design system's.
  const site = (css) => (selector) => declared(css, selector);
  const ds = (part) => (selector) => dsRule(part, selector);
  it.each([
    [".c-tab", ".c-tab:hover", ds("nav")],
    [".c-nav a", ".c-nav a:hover", ds("nav")],
    [".c-link", ".c-link:hover", ds("text")],
    [".c-link--quiet", ".c-link--quiet:hover", ds("text")],
    [".markdown-body a", ".markdown-body a:hover", site(BLOG)],
    [
      ".rail a",
      ".rail a:hover",
      site(read("src/components/socialicons/socialicons.module.css")),
    ],
  ])("%s -> %s", (resting, hover, rule) => {
    const before = rule(resting);
    const after = rule(hover);
    const visible = [
      "text-decoration",
      "text-decoration-line",
      "text-decoration-thickness",
      "text-decoration-color",
      "opacity",
    ].filter((prop) => prop in after && after[prop] !== before[prop]);
    expect(visible.length, `${hover} ${JSON.stringify(after)}`).toBeGreaterThan(
      0,
    );
  });

  it("keeps the underline off links drawn as buttons", () => {
    expect(dsRule("button", ".c-btn:hover")).toMatchObject({
      "text-decoration": "none",
    });
  });
});

// The card answers with its line and its arrow instead of an underline.
describe("card hover (DSG-27)", () => {
  const at = ["@layer cengo.components", "@media (hover: hover)"];
  const css = read("src/styles/cengo/parts/display.css").replace(
    /@layer [^{};]+;/g,
    "",
  );

  it("fills the line and moves the arrow of a card that is one link", () => {
    const line = declared(css, ".c-card:hover::after", at);
    expect(dsRule("display", ".c-card::after")["clip-path"]).toMatch(/40px/);
    expect(line["clip-path"]).toBe("inset(0 0 0 0)");
    const arrow = declared(
      css,
      ".c-card:hover .c-card__title:has(a)::before",
      at,
    );
    expect(arrow["mask-position"]).toBe("20px 0");
  });
});

describe("the whole blog card is the link (DSG-27 steps 3-4)", () => {
  it("stretches the title link over the card and rings the card on focus", () => {
    expect(dsRule("display", ".c-card")).toMatchObject({
      position: "relative",
    });
    expect(dsRule("display", ".c-card__title a::after")).toMatchObject({
      content: '""',
      position: "absolute",
      inset: "0",
    });
    expect(
      dsRule(
        "display",
        ".c-card:has(.c-card__title a:focus-visible, .c-card__go:focus-visible)",
      ),
    ).toMatchObject({
      outline: "2px solid var(--c-text)",
    });
  });

  describe("rendered /blog", () => {
    beforeEach(() => {
      document.head.innerHTML = "<title>x</title>";
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url) =>
          String(url).includes("lang=tr") ? json([POST_TR]) : json([POST_EN]),
        ),
      );
    });
    afterEach(() => vi.unstubAllGlobals());

    it("has exactly one link per card, inside the title, to the post", async () => {
      renderBlog("/blog");
      await screen.findByRole("link", { name: POST_EN.title });
      const cards = [...document.querySelectorAll(".blog-card.c-card")];
      expect(cards.length).toBeGreaterThan(0);
      for (const card of cards) {
        const links = card.querySelectorAll("a");
        expect(links).toHaveLength(1);
        expect(links[0].closest(".blog-post-title")).not.toBeNull();
        expect(links[0].getAttribute("href")).toMatch(
          /^(\/tr)?\/blog\/[\w-]+$/,
        );
      }
    });
  });
});
