// FE-35 / DSG-06: the Mermaid configuration comes from the site's theme
// tokens, is valid for Mermaid's colour maths (hex), keeps labels readable on
// their node fills in both themes, and leaves no hard-coded palette in src/.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  THEME_TOKENS,
  contrast,
  mermaidConfig,
  mix,
  parseColor,
  readTokens,
  themeVariables,
  toHex,
  tokensForTheme,
} from "../../../src/lib/mermaidTheme.js";
import { GLOBAL_CSS } from "../css-arch/global-css.js";
import { systemRule } from "../css/support.js";

const ROOT = join(import.meta.dirname, "..", "..", "..");
const INDEX_CSS = GLOBAL_CSS;

// The declarations of a top-level rule in src/styles/tokens.css.
function tokenBlock(selector) {
  const start = INDEX_CSS.indexOf(`\n${selector} {`);
  expect(start, `${selector} block`).toBeGreaterThanOrEqual(0);
  const body = INDEX_CSS.slice(
    INDEX_CSS.indexOf("{", start) + 1,
    INDEX_CSS.indexOf("}", start),
  );
  return Object.fromEntries(
    body
      .split(";")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const colon = line.indexOf(":");
        return [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
      }),
  );
}

const BLOCKS = { dark: ":root", light: '[data-theme="light"]' };

// The custom properties <html> computes in a theme: the site's tokens
// (aliases) over the design system's --c-* tokens, with var() substituted,
// which is what readTokens() gets from getComputedStyle in the browser.
const systemBlock = (selector) =>
  systemRule("tokens", selector, "cengo.tokens");
const THEME_CSS = { dark: { ...systemBlock(":root"), ...tokenBlock(":root") } };
THEME_CSS.light = {
  ...THEME_CSS.dark,
  ...systemBlock(BLOCKS.light),
  ...tokenBlock(BLOCKS.light),
};
const computed = (theme, name) => {
  const value = THEME_CSS[theme][name];
  const ref = /^var\((--[\w-]+)\)$/.exec(value ?? "");
  return ref ? computed(theme, ref[1]) : value;
};

describe("colour helpers", () => {
  it("parses #rgb, #rrggbb and rgb() and rejects everything else", () => {
    expect(parseColor("#fff")).toEqual([255, 255, 255]);
    expect(parseColor(" #0C0c0c ")).toEqual([12, 12, 12]);
    expect(parseColor("rgb(1, 2, 3)")).toEqual([1, 2, 3]);
    expect(parseColor("rgba(1 2 3 / 50%)")).toEqual([1, 2, 3]);
    for (const bad of [
      "",
      "red",
      "#ggg",
      "#12345",
      "var(--x)",
      null,
      undefined,
    ]) {
      expect(parseColor(bad), String(bad)).toBeNull();
    }
  });

  it("normalises to #rrggbb", () => {
    expect(toHex("#abc")).toBe("#aabbcc");
    expect(toHex("rgb(255, 0, 16)")).toBe("#ff0010");
    expect(toHex("nope")).toBeNull();
  });

  it("mixes and measures contrast", () => {
    expect(mix("#000000", "#ffffff", 0)).toBe("#000000");
    expect(mix("#000000", "#ffffff", 1)).toBe("#ffffff");
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
  });
});

describe("THEME_TOKENS equals src/styles/tokens.css", () => {
  it.each(Object.keys(BLOCKS))("%s", (theme) => {
    const tokens = THEME_TOKENS[theme];
    expect(toHex(computed(theme, "--bg-color"))).toBe(tokens.bg);
    expect(toHex(computed(theme, "--text-color"))).toBe(tokens.text);
    expect(toHex(computed(theme, "--text-muted"))).toBe(tokens.muted);
  });
});

// FE-01: the hairline is 18% of the text colour over the page, declared once
// on :root and resolved per theme (dark ~#383838, light ~#d1d1d1; it was
// #3a3a3a / #d4d4d4).
const BORDER_MIX = 0.18;
const resolveBorder = ({ bg, text }) => mix(bg, text, BORDER_MIX);

describe("--border-color (DSG-06, shared token contract of the design plan)", () => {
  it("is one color-mix of the theme's text over its background", () => {
    // The site's hairline is the design system's --c-line: 18% of --c-text
    // over --c-bg, which are the theme's text and page colours.
    expect(tokenBlock(BLOCKS.dark)["--border-color"]).toBe("var(--c-line)");
    expect(THEME_CSS.dark["--c-line"]).toBe(
      "color-mix(in srgb, var(--c-text) 18%, var(--c-bg))",
    );
    for (const theme of Object.keys(BLOCKS)) {
      expect(toHex(computed(theme, "--c-text")), theme).toBe(
        THEME_TOKENS[theme].text,
      );
      expect(toHex(computed(theme, "--c-bg")), theme).toBe(
        THEME_TOKENS[theme].bg,
      );
    }
    expect(tokenBlock(BLOCKS.light)).not.toHaveProperty("--border-color");
    expect(systemBlock(BLOCKS.light)).not.toHaveProperty("--c-line");
    expect(resolveBorder(THEME_TOKENS.dark)).toBe("#383838");
    expect(resolveBorder(THEME_TOKENS.light)).toBe("#d1d1d1");
  });

  it("is a quiet edge that is still distinguishable from the page", () => {
    for (const theme of Object.keys(BLOCKS)) {
      const border = resolveBorder(THEME_TOKENS[theme]);
      expect(contrast(border, THEME_TOKENS[theme].bg), theme).toBeGreaterThan(
        1.3,
      );
    }
  });
});

describe("themeVariables", () => {
  it.each(Object.entries(THEME_TOKENS))(
    "%s: every colour is #rrggbb",
    (_t, tokens) => {
      const variables = themeVariables(tokens);
      for (const [name, value] of Object.entries(variables)) {
        if (["darkMode", "fontFamily", "dropShadow"].includes(name)) continue;
        expect(value, name).toMatch(/^#[0-9a-f]{6}$/);
      }
    },
  );

  it("sets darkMode from the background", () => {
    expect(themeVariables(THEME_TOKENS.dark).darkMode).toBe(true);
    expect(themeVariables(THEME_TOKENS.light).darkMode).toBe(false);
  });

  it.each(Object.entries(THEME_TOKENS))(
    "%s: node text is readable on the node, cluster and note fills (>= 4.5:1)",
    (_theme, tokens) => {
      const v = themeVariables(tokens);
      for (const fill of [
        v.mainBkg,
        v.primaryColor,
        v.secondaryColor,
        v.tertiaryColor,
        v.clusterBkg,
        v.noteBkgColor,
        v.actorBkg,
      ]) {
        expect(contrast(v.nodeTextColor, fill), fill).toBeGreaterThanOrEqual(
          4.5,
        );
        expect(contrast(v.primaryTextColor, fill), fill).toBeGreaterThanOrEqual(
          4.5,
        );
      }
      // Text on the page background (edge labels, titles).
      expect(contrast(v.titleColor, tokens.bg)).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(v.edgeLabelBackground, v.textColor),
      ).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(Object.entries(THEME_TOKENS))(
    "%s: lines and node borders are visible on the page (>= 3:1)",
    (_theme, tokens) => {
      const v = themeVariables(tokens);
      expect(contrast(v.lineColor, tokens.bg)).toBeGreaterThanOrEqual(3);
      expect(contrast(v.nodeBorder, tokens.bg)).toBeGreaterThanOrEqual(3);
    },
  );

  it.each(Object.entries(THEME_TOKENS))(
    "%s: every stroke inside the diagram is visible on the page (>= 3:1)",
    (_theme, tokens) => {
      const v = themeVariables(tokens);
      for (const name of [
        "primaryBorderColor",
        "secondaryBorderColor",
        "tertiaryBorderColor",
        "nodeBorder",
        "clusterBorder",
        "noteBorderColor",
        "actorBorder",
        "actorLineColor",
        "signalColor",
        "labelBoxBorderColor",
        "lineColor",
      ]) {
        expect(contrast(v[name], tokens.bg), name).toBeGreaterThanOrEqual(3);
      }
    },
  );

  it("draws flat nodes: no drop shadow (the site has none)", () => {
    for (const tokens of Object.values(THEME_TOKENS)) {
      expect(themeVariables(tokens).dropShadow).toBe("none");
    }
  });

  it("gives the label its exact page colour: black on white, white on black", () => {
    expect(themeVariables(THEME_TOKENS.light).nodeTextColor).toBe("#000000");
    expect(themeVariables(THEME_TOKENS.dark).nodeTextColor).toBe("#ffffff");
  });
});

describe("mermaidConfig", () => {
  const config = mermaidConfig(THEME_TOKENS.dark);

  it("is the safe, token-based base theme", () => {
    expect(config).toMatchObject({
      startOnLoad: false,
      securityLevel: "strict",
      suppressErrorRendering: true,
      theme: "base",
      fontFamily: "Raleway, sans-serif",
    });
    expect(config.themeVariables).toEqual(themeVariables(THEME_TOKENS.dark));
  });

  it("draws at natural size: no max-width shrinking for any diagram type (DSG-06)", () => {
    expect(config.flowchart).toEqual({ useMaxWidth: false });
    for (const type of [
      "sequence",
      "class",
      "state",
      "er",
      "gantt",
      "pie",
      "mindmap",
    ]) {
      expect(config[type], type).toEqual({ useMaxWidth: false });
    }
  });

  it("differs between the themes only through the tokens", () => {
    const light = mermaidConfig(THEME_TOKENS.light);
    expect(light.themeVariables.background).toBe("#ffffff");
    expect(config.themeVariables.background).toBe("#0c0c0c");
    expect(light.theme).toBe(config.theme);
  });
});

describe("tokensForTheme / readTokens", () => {
  it("returns the static tokens of a theme, dark for anything else", () => {
    expect(tokensForTheme("light")).toBe(THEME_TOKENS.light);
    expect(tokensForTheme("dark")).toBe(THEME_TOKENS.dark);
    expect(tokensForTheme(undefined)).toBe(THEME_TOKENS.dark);
  });

  it("reads the CSS variables of <html>", () => {
    const style = document.createElement("style");
    style.textContent =
      ":root{--bg-color:#102030;--text-color:#eee;--text-muted:rgb(10, 20, 30)}";
    document.head.append(style);
    try {
      expect(readTokens()).toEqual({
        bg: "#102030",
        text: "#eeeeee",
        muted: "#0a141e",
      });
    } finally {
      style.remove();
    }
  });

  it("falls back to the static tokens of the current theme for a missing or invalid variable", () => {
    document.documentElement.setAttribute("data-theme", "light");
    const style = document.createElement("style");
    style.textContent = ":root{--bg-color:not-a-colour}";
    document.head.append(style);
    try {
      expect(readTokens()).toEqual(THEME_TOKENS.light);
    } finally {
      style.remove();
    }
  });
});
