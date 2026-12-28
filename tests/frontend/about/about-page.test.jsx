// About page semantics: SEO-13 (heading outline, skills as a list), FE-27
// (stable structure, fixed headings), SEO-20 / DSG-34 (no lang="5", Services
// in the same 5/7 grid) and the corrected section titles (MKT-09, DSG-23).
// W6-MKT-about-positioning (MKT-05, MKT-15, MKT-04, SEO-18) grew the outline
// to eight sections and turned the skills into five groups of chips.
import { render, screen } from "@testing-library/react";
import axe from "axe-core";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { getContent } from "../../../src/content/index.js";
import { About } from "../../../src/pages/about";
import aboutStyles from "../../../src/pages/about/about.module.css";
import { systemRule } from "../css/support.js";

const { services, skills } = getContent("en");

function renderAbout() {
  return render(
    <MemoryRouter initialEntries={["/about"]}>
      <About />
    </MemoryRouter>,
  );
}

const headingTags = () =>
  [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")].map((heading) =>
    heading.tagName.toLowerCase(),
  );

// BCP 47 language tags the site uses (T-12).
const VALID_LANGS = new Set(["en", "tr"]);

describe("About heading outline (SEO-13, FE-27, MKT-15)", () => {
  it("renders one h1, an h2 per section and h3s below them, without skipping a level", () => {
    renderAbout();

    expect(headingTags()).toEqual([
      "h1",
      "h2", // story
      "h2", // proof
      "h3", // worked with
      "h3", // hackathon wins (references stay hidden: none exist)
      "h2", // work timeline
      "h3", // additional ventures
      "h2", // skills
      "h2", // services
      ...services.map(() => "h3"),
      "h2", // hackathons and awards
      "h2", // talks, workshops and media
      "h2", // call to action
    ]);
    expect(document.querySelectorAll("h1")).toHaveLength(1);
    expect(document.querySelectorAll("h2")).toHaveLength(8);
  });

  it("names the sections without typos, in sentence case", () => {
    renderAbout();

    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent),
    ).toEqual([
      "My story",
      "Where I’ve worked and what I’ve won",
      "Work timeline",
      "Skills",
      "Services",
      "Hackathons and awards",
      "Talks, workshops and media",
      "Let’s work together",
    ]);
    expect(document.body.textContent).not.toMatch(/Timline|abit about|my self/);
  });

  it("sizes the headings with the design system's title classes, largest first", () => {
    renderAbout();

    expect(document.querySelector("h1")).toHaveClass("c-hero");
    for (const heading of document.querySelectorAll("h2")) {
      expect(heading).toHaveClass("c-title");
    }
    for (const heading of document.querySelectorAll(".service_ h3")) {
      expect(heading).toHaveClass("c-heading", aboutStyles.serviceTitle);
    }
    // The visual order follows the outline: h1 > h2 > h3.
    expect(systemRule("text", ".c-hero")["font-size"]).toBe("var(--c-fs-2xl)");
    expect(systemRule("text", ".c-title")["font-size"]).toBe("var(--c-fs-xl)");
    expect(systemRule("text", ".c-heading")["font-size"]).toBe(
      "var(--c-fs-lg)",
    );
  });

  it("lists the skills as five named groups of chips, none of them a heading", () => {
    renderAbout();

    const groups = document.querySelectorAll(".skill-groups > li");
    expect(groups).toHaveLength(5);
    expect(groups).toHaveLength(skills.length);
    expect(
      [...groups].map(
        (li) => li.querySelector(`.${aboutStyles.skillGroupName}`).textContent,
      ),
    ).toEqual(skills.map((group) => group.name));
    // The chips are the design system's badges.
    expect(
      [...document.querySelectorAll(".skill-groups li.c-badge")].map(
        (li) => li.textContent,
      ),
    ).toEqual(skills.flatMap((group) => group.items));
    // Each chip list is named by its group label.
    for (const list of document.querySelectorAll(
      `.${aboutStyles.skillGroupItems}`,
    )) {
      const label = document.getElementById(
        list.getAttribute("aria-labelledby"),
      );
      expect(label).toBe(list.previousElementSibling);
    }
    expect(
      document.querySelectorAll(".skill-groups :is(h1, h2, h3, h4, h5, h6)"),
    ).toHaveLength(0);
    // No percentage bars any more (MKT-05 step 3).
    expect(
      document.querySelectorAll(".progress-item, [role=progressbar]"),
    ).toHaveLength(0);
  });
});

describe("About grid and attributes (SEO-20, DSG-34, FE-28)", () => {
  it('has no lang="5" and only valid lang values', () => {
    renderAbout();

    expect(document.querySelector('[lang="5"]')).toBeNull();
    for (const element of document.body.querySelectorAll("[lang]")) {
      expect(VALID_LANGS.has(element.lang)).toBe(true);
    }
  });

  it("puts all seven section titles, Services included, in a col-lg-5 column", () => {
    renderAbout();

    expect(document.querySelectorAll(".section-gap > .col-lg-5")).toHaveLength(
      7,
    );
    const services = screen.getByRole("heading", {
      level: 2,
      name: "Services",
    });
    expect(services.parentElement).toHaveClass("col-lg-5");
  });

  it("uses no Bootstrap 4 names on the divider", () => {
    renderAbout();

    const divider = document.querySelector("hr.section-rule");
    expect(divider).not.toHaveClass("ml-0");
    expect(divider).not.toHaveClass("text-left");
  });

  it("passes the axe heading, list and lang rules", async () => {
    const { container } = renderAbout();

    const results = await axe.run(container, {
      runOnly: {
        type: "rule",
        values: [
          "heading-order",
          "empty-heading",
          "list",
          "listitem",
          "valid-lang",
          "th-has-data-cells",
          "td-has-header",
          "td-headers-attr",
          "scope-attr-valid",
          "aria-valid-attr-value",
          "link-name",
        ],
      },
      resultTypes: ["violations"],
    });

    expect(results.violations.map(({ id }) => id)).toEqual([]);
  });
});
