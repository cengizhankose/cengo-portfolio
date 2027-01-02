// @vitest-environment node
//
// Static checks for the contact package. jsdom loads no stylesheets, so the
// DSG-04 / DSG-13 computed-style criteria are checked on the CSS source; the
// grep criteria of MKT-11, MKT-09, SEC-24 and FE-24 run on the files.
import { readdirSync } from "node:fs";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";
import {
  ROOT as ROOT_DIR,
  declared,
  read,
  stripComments,
  systemRule,
} from "../css/support.js";

const ROOT = `${ROOT_DIR}/`;

// The design system's colour values per theme (src/styles/cengo/parts/
// tokens.css): dark on :root, light overrides on [data-theme="light"].
const SYSTEM = {
  dark: systemRule("tokens", ":root", "cengo.tokens"),
  light: {
    ...systemRule("tokens", ":root", "cengo.tokens"),
    ...systemRule("tokens", '[data-theme="light"]', "cengo.tokens"),
  },
};

// A `var(--c-x)` (or a literal) resolved to its #hex value in `theme`.
function resolve(value, theme) {
  const name = /^var\((--c-[\w-]+)\)$/.exec(value)?.[1];
  return name ? resolve(SYSTEM[theme][name], theme) : value;
}

// WCAG 2.x contrast ratio for #rgb / #rrggbb.
function contrast(a, b) {
  const luminance = (hex) => {
    const full =
      hex.length === 4 ? hex.replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3") : hex;
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(full.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const THEMES = ["dark", "light"];
const field = (selector) => systemRule("form", selector);

// jsdom loads no CSS: the fields, labels, button and alert are the design
// system's (.c-field__label, .c-input, .c-btn, .c-alert), so the checks read
// its rules and resolve its --c-* values in both themes.
describe("contact form styles (DSG-04, DSG-13)", () => {
  const css = read("src/pages/contact/contact.module.css");
  const page = read("src/pages/contact/index.jsx");

  it("colours labels with the text colour, AA on the page in both themes", () => {
    expect(page.match(/className="c-field__label"/g)).toHaveLength(4);
    const label = field(".c-field__label");
    expect(label.color).toBe("var(--c-text)");
    for (const theme of THEMES) {
      expect(
        contrast(resolve(label.color, theme), resolve("var(--c-bg)", theme)),
        theme,
      ).toBeGreaterThanOrEqual(4.5);
    }
    // No local rule recolours them.
    expect(stripComments(css)).not.toMatch(/label/);
  });

  it("colours placeholders with the muted colour at full opacity, AA on the field at rest and focused", () => {
    expect(field(".c-input::placeholder")).toEqual({
      color: "var(--c-muted)",
      opacity: "1",
    });
    // The site's --text-muted is the same value (src/styles/tokens.css).
    const tokens = read("src/styles/tokens.css");
    expect(declared(tokens, ":root")["--text-muted"]).toBe(
      SYSTEM.dark["--c-muted"],
    );
    expect(declared(tokens, '[data-theme="light"]')["--text-muted"]).toBe(
      SYSTEM.light["--c-muted"],
    );
    const rest = field(".c-input").background;
    const focused = field(".c-input:focus-visible")["background-color"];
    for (const theme of THEMES) {
      for (const bg of [rest, focused]) {
        expect(
          contrast(resolve("var(--c-muted)", theme), resolve(bg, theme)),
          `${theme} on ${bg}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("keeps the focused field on the theme colours without a glow", () => {
    const input = field(".c-input");
    const focus = field(".c-input:focus-visible");
    expect(input.color).toBe("var(--c-text)");
    expect(focus["border-color"]).toBe("var(--c-text)");
    expect(focus["background-color"]).toBe("var(--c-raise)");
    // The shorthand would drop the select's arrow (a background-image).
    for (const state of [":focus-visible", ":disabled"]) {
      expect(field(`.c-input${state}`)).not.toHaveProperty("background");
    }
    for (const rule of [input, focus]) {
      expect(rule).not.toHaveProperty("box-shadow");
    }
    for (const theme of THEMES) {
      expect(
        contrast(
          resolve(input.color, theme),
          resolve(focus["background-color"], theme),
        ),
        theme,
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("draws a 2px solid text-colour ring on focus-visible fields, the button and the alert", () => {
    expect(field(".c-input:focus-visible").outline).toBe(
      "2px solid var(--c-text)",
    );
    expect(page).toMatch(
      /className=\{`c-btn c-btn--primary c-btn--lg \$\{styles\.submit\}`\}/,
    );
    expect(systemRule("button", ".c-btn:focus-visible")).toEqual({
      outline: "2px solid var(--c-text)",
      "outline-offset": "3px",
    });
    expect(systemRule("feedback", ".c-alert:focus-visible")).toEqual({
      outline: "2px solid var(--c-text)",
      "outline-offset": "2px",
    });
  });

  it("spaces the fields with the form's gap, not margins on the fields (DSG-34)", () => {
    expect(declared(css, ".contactForm")).toMatchObject({
      display: "grid",
      gap: "var(--space-3)",
    });
    expect(field(".c-input").margin).toBe("0");
    expect(stripComments(css)).not.toMatch(/c-input[^{]*\{[^}]*margin/);
  });

  it("tells success from error by the alert's tone, each edge 3:1 on the page", () => {
    expect(page).toMatch(
      /data-tone=\{formData\.status === "success" \? "ok" : "bad"\}/,
    );
    expect(page).toMatch(/role="alert"/);
    const alert = (selector) => systemRule("feedback", selector);
    expect(alert(".c-alert")["border-left"]).toBe("3px solid var(--_t)");
    const ok = alert('.c-alert[data-tone="ok"]')["--_t"];
    const bad = alert('.c-alert[data-tone="bad"]')["--_t"];
    expect([ok, bad]).toEqual(["var(--c-ok)", "var(--c-bad)"]);
    for (const theme of THEMES) {
      const [okHex, badHex] = [resolve(ok, theme), resolve(bad, theme)];
      expect(okHex).not.toBe(badHex);
      for (const edge of [okHex, badHex]) {
        expect(
          contrast(edge, resolve("var(--c-bg)", theme)),
          `${theme} ${edge}`,
        ).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it("moves the honeypot off screen instead of display:none", () => {
    const trap = declared(css, ".honeypot");
    expect(trap).toMatchObject({ position: "absolute", left: "-10000px" });
    expect(trap).not.toHaveProperty("display");
  });
});

describe("contact source (MKT-11, MKT-09, FE-36, W1 lint handoff)", () => {
  const page = read("src/pages/contact/index.jsx");

  it("updates the form state only with functional updates", () => {
    // MKT-11: grep -nE "setFormdata\(\{" → 0 lines
    expect(page).not.toMatch(/setFormdata\(\{/);
  });

  it("never renders the raw EmailJS error text", () => {
    const lines = page.split("\n").filter((line) => /error\.text/.test(line));
    expect(lines.every((line) => /console\./.test(line))).toBe(true);
    expect(page).not.toMatch(/`[^`]*\$\{error/);
  });

  it("has no prototype-builtins call and no phone-number branch", () => {
    expect(page).not.toMatch(/hasOwnProperty/);
    expect(page).not.toMatch(/YOUR_FONE/);
  });

  it("keeps the status messages free of exclamation marks and typos", async () => {
    // FE-14: the messages live in src/i18n/{en,tr}/contact.js.
    const { DICTIONARIES } = await import("../../../src/i18n/translate.js");
    for (const dict of Object.values(DICTIONARIES)) {
      const texts = ["success", "error", "rateLimited", "emailMe"].map(
        (key) => dict[`contact.${key}`],
      );
      for (const text of texts) {
        expect(text).not.toContain("!");
        expect(text).not.toMatch(/thankyou|messege|faild/i);
      }
      expect(dict["contact.error"]).toContain("{emailMe}");
      expect(dict["contact.rateLimited"]).toContain("{emailMe}");
    }
  });
});

describe("EmailJS SDK (SEC-24, FE-24)", () => {
  const pkg = JSON.parse(read("package.json"));

  it("depends on @emailjs/browser and no longer on emailjs-com", () => {
    // bundled by Vite: a devDependency since W10 (BE-15)
    expect(pkg.devDependencies["@emailjs/browser"]).toBeTruthy();
    expect(Object.keys(pkg.dependencies)).not.toContain("emailjs-com");
    expect(Object.keys(pkg.devDependencies)).not.toContain("emailjs-com");
    expect(read("package.json")).not.toContain("emailjs-com");
    expect(read("bun.lock")).not.toContain("emailjs-com");
  });

  // v4 reads localStorage while its module loads and throws SecurityError
  // when site data is blocked. A static import put it in the main chunk and
  // blanked every route, so the contact page loads it with import() on send.
  it("loads the v4 SDK on demand, never with a static import", () => {
    const page = read("src/pages/contact/index.jsx");
    expect(page).toMatch(/import\(\s*"@emailjs\/browser"\s*\)/);
    expect(page).not.toMatch(/from\s+["']@emailjs\/browser["']/);
    expect(page).not.toMatch(/^\s*import\s+["']@emailjs\/browser["']/m);
    expect(page).not.toContain("emailjs-com");
  });

  it("is not imported statically anywhere in src", () => {
    const sources = readdirSync(`${ROOT}src`, { recursive: true }).filter(
      (file) => /\.(jsx?|tsx?|mjs)$/.test(file),
    );
    const staticImports = sources.filter((file) =>
      /(from\s+|^\s*import\s+)["']@emailjs\//m.test(read(`src/${file}`)),
    );
    expect(sources.length).toBeGreaterThan(20);
    expect(staticImports).toEqual([]);
  });
});

describe("lint (W3 gate: zero findings in this package's files)", () => {
  it("reports no errors or warnings", async () => {
    const eslint = new ESLint({ cwd: ROOT });
    const results = await eslint.lintFiles([
      "src/pages/contact/index.jsx",
      "src/pages/about/index.jsx",
      "src/pages/home/index.jsx",
      "src/pages/portfolio/index.jsx",
      "src/header/index.jsx",
      "src/content/shared.js",
    ]);

    const findings = results.flatMap(({ filePath, messages }) =>
      messages.map(
        ({ ruleId, line }) =>
          `${filePath.slice(ROOT.length)}:${line} ${ruleId}`,
      ),
    );
    expect(findings).toEqual([]);
  }, 60_000);
});
