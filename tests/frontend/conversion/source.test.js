// @vitest-environment node
//
// Static checks for the conversion package that jsdom cannot make: the CSS
// source (DSG-28 focus ring, the anchor button), the page sources (no block
// inside the link, no 'Send' literal, tracking through track() only, no
// static EmailJS import) and the analytics catalogue (no event that does not
// exist).
import { existsSync } from "node:fs";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";
import {
  CTA_IDS,
  EVENT_NAMES,
  isKnownEvent,
} from "../../../src/lib/analytics/events.js";
import { ROOT, read, stripComments, systemRule } from "../css/support.js";

const HOME_CSS = read("src/pages/home/home.module.css");
const HOME = read("src/pages/home/index.jsx");
const CONTACT = read("src/pages/contact/index.jsx");

// The hero's button and evidence link are the design system's .c-btn and
// .c-link: their rules live in the vendored parts (never edited).
const RING = { outline: "2px solid var(--c-text)", "outline-offset": "3px" };

describe("hero button (DSG-28)", () => {
  it("has a 2px solid text-colour focus ring outside the button box", () => {
    expect(systemRule("button", ".c-btn:focus-visible")).toEqual(RING);
    // --c-text is the site's text colour (src/styles/tokens.css).
    expect(read("src/styles/tokens.css")).toContain(
      "--text-color: var(--c-text);",
    );
  });

  it("the evidence link has the same ring", () => {
    expect(systemRule("text", ".c-link:focus-visible")).toEqual(RING);
  });

  it("the system's ring is not beaten by Bootstrap: cengo is layered above vendor (FE-20)", () => {
    expect(read("src/styles/bootstrap-subset.scss")).toMatch(
      /@layer vendor \{/,
    );
    const order = /@layer ([\w, ]+);/.exec(read("src/styles/layers.css"))[1];
    const layers = order.split(/,\s*/);
    expect(layers.indexOf("vendor")).toBeLessThan(layers.indexOf("cengo"));
    // No local rule restyles the hero button.
    expect(stripComments(HOME_CSS)).not.toMatch(/c-btn|button_h/);
  });

  it("the button does not animate its outline (no `transition: all`)", () => {
    const rule = systemRule("button", ".c-btn");
    const animated = rule["transition-property"] ?? rule.transition;
    expect(animated).toBeDefined();
    expect(animated).not.toMatch(/all|outline/);
  });

  // FE-01: the sliding fill layers of the template's button kit are gone;
  // the hero uses the design system's one button style.
  it("has no ring-layer kit left (the button stylesheet is gone)", () => {
    expect(
      existsSync(`${ROOT}/src/components/actionbutton/button.module.css`),
    ).toBe(false);
    expect(HOME).not.toMatch(/\.ring|hasRings/);
  });

  it("the old About button style is gone", () => {
    expect(HOME_CSS).not.toContain("#button_p");
  });
});

describe("hero markup (DSG-28, MKT-19)", () => {
  it("the button is the Link itself: no <div> between its tags", () => {
    const start = HOME.indexOf('id="button_h"');
    const button = HOME.slice(start, HOME.indexOf("</Link>", start));
    expect(start).toBeGreaterThan(0);
    expect(button).not.toMatch(/<div\b/);
    expect(button).toContain('className="c-btn c-btn--primary"');
    expect(HOME).not.toContain("button_p");
  });

  it("uses no timer or animation frame (the hero stays CSS-only)", () => {
    expect(HOME).not.toMatch(/setInterval|setTimeout|requestAnimationFrame/);
  });
});

describe("contact page source (MKT-10, ANL-02)", () => {
  it("has no 'Send' literal (MKT-10 criterion 1)", () => {
    expect(CONTACT).not.toMatch(/"Send"/);
  });

  it("does not import the EmailJS SDK statically (W3: it is loaded on send)", () => {
    expect(CONTACT).not.toMatch(/^import .*@emailjs\/browser/m);
  });

  it("drops console.log of form results (ANL-02 step 3)", () => {
    expect(CONTACT).not.toMatch(/console\.log/);
  });

  it("the project type field is named project_type, never 'subject' (the honeypot's name)", () => {
    expect(CONTACT).toContain('name="project_type"');
    expect(CONTACT).not.toContain('name="subject"');
  });

  it("never passes the typed text or address to track()", () => {
    const calls = CONTACT.match(/track\([\s\S]*?\);/g) ?? [];
    expect(calls.length).toBeGreaterThanOrEqual(4);
    for (const call of calls) {
      expect(call).not.toMatch(/formData\.(name|email|message)\b/);
      expect(call).not.toMatch(/\berror\.text\b|\.text\b/);
    }
  });
});

describe("events of this package exist in the catalogue (ANL-02, W2 handoff)", () => {
  it("every track('…') name in the two pages is a known event", () => {
    const names = [
      ...HOME.matchAll(/track\(\s*"([a-z_]+)"/g),
      ...CONTACT.matchAll(/track\(\s*"([a-z_]+)"/g),
    ].map((match) => match[1]);
    expect(new Set(names)).toEqual(
      new Set([
        "cta_clicked",
        "email_link_clicked",
        "contact_form_started",
        "contact_form_submitted",
      ]),
    );
    for (const name of names) expect(isKnownEvent(name)).toBe(true);
  });

  it("a failed send is contact_form_submitted with result 'error', not a second event", () => {
    expect(EVENT_NAMES).not.toContain("contact_form_failed");
    expect(`${HOME}${CONTACT}`).not.toContain("contact_form_failed");
  });

  it("the hero ids are registered CTA ids", () => {
    expect(CTA_IDS).toContain("hero_contact");
    expect(CTA_IDS).toContain("hero_portfolio");
    expect(HOME).toContain("CTA.HERO_CONTACT");
    expect(HOME).toContain("CTA.HERO_PORTFOLIO");
  });
});

describe("lint (jsx-no-literals covers the new markup)", () => {
  it("the two pages and the helpers report nothing", async () => {
    const eslint = new ESLint({ cwd: ROOT });
    const results = await eslint.lintFiles([
      "src/pages/home",
      "src/pages/contact",
      "src/lib/analytics/buckets.js",
    ]);
    const messages = results.flatMap((result) =>
      result.messages.map((m) => `${result.filePath}:${m.line} ${m.ruleId}`),
    );
    expect(messages).toEqual([]);
  }, 60_000);
});
