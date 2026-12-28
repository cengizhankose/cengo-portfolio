// The ProofStrip component (MKT-04, src/components/proofstrip): variants,
// references that appear only when two complete ones exist, links only where
// a record has public evidence. The home page sections of W11 reuse it.
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import proofStyles from "../../../src/components/proofstrip/proofstrip.module.css";

vi.mock("../../../src/content/index.js", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, getContent: vi.fn(actual.getContent) };
});

const { getContent } = await import("../../../src/content/index.js");
const {
  AwardLine,
  DotLine,
  MIN_TESTIMONIALS,
  ProofStrip,
  isCompleteTestimonial,
} = await import("../../../src/components/proofstrip");

const real = getContent.getMockImplementation();

const reference = (n, extra = {}) => ({
  id: `ref-${n}`,
  quote: `Quote number ${n} with a concrete result.`,
  name: `Name ${n}`,
  role: `Role ${n}`,
  company: `Company ${n}`,
  ...extra,
});

// Gives the EN content these references, nothing else changed.
function withReferences(testimonials) {
  getContent.mockImplementation((locale) => {
    const content = real(locale);
    return { ...content, proof: { ...content.proof, testimonials } };
  });
}

const renderStrip = (props) =>
  render(
    <MemoryRouter initialEntries={["/about"]}>
      <ProofStrip {...props} />
    </MemoryRouter>,
  );

afterEach(() => getContent.mockImplementation(real));

describe("references (MKT-04 step 6)", () => {
  it("need two complete entries before the block is rendered", () => {
    expect(MIN_TESTIMONIALS).toBe(2);

    withReferences([]);
    const none = renderStrip();
    expect(none.container.querySelectorAll("figure")).toHaveLength(0);
    none.unmount();

    withReferences([reference(1)]);
    const one = renderStrip();
    expect(one.container.querySelectorAll("figure")).toHaveLength(0);
    expect(screen.queryByText("References")).toBeNull();
    one.unmount();

    // Two entries, but one is incomplete: still one short.
    withReferences([reference(1), reference(2, { company: "" })]);
    const partial = renderStrip();
    expect(partial.container.querySelectorAll("figure")).toHaveLength(0);
  });

  it("render as figures with quote, name, role and company", () => {
    withReferences([reference(1), reference(2), reference(3, { name: " " })]);
    const { container } = renderStrip();

    expect(
      screen.getByRole("heading", { level: 3, name: "References" }),
    ).toBeInTheDocument();
    expect(container.querySelectorAll("figure blockquote")).toHaveLength(2);
    const first = container.querySelector("figure");
    expect(
      within(first).getByText("Quote number 1 with a concrete result."),
    ).toBeInTheDocument();
    // Name, then role and company, as separate runs of text: the space keeps
    // a screen reader from reading "Name 1Role 1" as one word.
    const caption = first.querySelector("figcaption");
    expect(caption.textContent).toBe("Name 1 Role 1 — Company 1");
    expect([...caption.children].map((part) => part.textContent)).toEqual([
      "Name 1",
      "Role 1 — Company 1",
    ]);
    expect(first).toHaveClass("c-quote");
  });

  it("isCompleteTestimonial wants quote, name, role and company", () => {
    expect(isCompleteTestimonial(reference(1))).toBe(true);
    for (const field of ["quote", "name", "role", "company"]) {
      expect(isCompleteTestimonial(reference(1, { [field]: "" }))).toBe(false);
      expect(isCompleteTestimonial(reference(1, { [field]: undefined }))).toBe(
        false,
      );
    }
    expect(isCompleteTestimonial(null)).toBe(false);
  });
});

describe("variants", () => {
  it("defaults to the full strip; compact is the same content, tighter", () => {
    const full = renderStrip();
    expect(full.container.firstElementChild).toHaveClass(
      proofStyles.proofstrip,
    );
    expect(full.container.firstElementChild).not.toHaveClass(
      proofStyles.proofCompact,
    );
    const fullText = full.container.textContent;
    full.unmount();

    const compact = renderStrip({ variant: "compact" });
    expect(compact.container.firstElementChild).toHaveClass(
      proofStyles.proofstrip,
      proofStyles.proofCompact,
    );
    expect(compact.container.textContent).toBe(fullText);
    compact.unmount();

    const other = renderStrip({ variant: "huge" });
    expect(other.container.firstElementChild).not.toHaveClass(
      proofStyles.proofCompact,
    );
  });

  it("labels its lists with its own h3s and leaves the section title to the page", () => {
    renderStrip();

    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
    expect(
      screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent),
    ).toEqual(["Worked with", "Hackathon wins"]);
    for (const list of screen.getAllByRole("list")) {
      expect(list).toHaveAccessibleName();
    }
  });

  it("points the archive link at /about#awards in the page language", () => {
    renderStrip();
    expect(screen.getByRole("link", { name: /See all/ })).toHaveAttribute(
      "href",
      "/about#awards",
    );
  });
});

describe("AwardLine and DotLine", () => {
  it("links the whole line to the first evidence link, only when there is one", () => {
    const linked = render(
      <AwardLine
        award={{
          event: "Event",
          year: 2026,
          place: "1st place",
          project: "P",
          links: [
            { label: "Main", url: "https://example.com/x" },
            { label: "More", url: "https://example.com/y", hreflang: "tr" },
          ],
        }}
      />,
    );
    // An http(s) evidence link opens in a new tab (ExternalLink, MKT-23).
    expect(linked.container.textContent).toBe(
      "Event · 2026 · 1st place · P (opens in a new tab)",
    );
    expect(linked.container.querySelector("a")).toHaveAttribute(
      "href",
      "https://example.com/x",
    );
    expect(linked.container.querySelector("a")).toHaveAttribute(
      "target",
      "_blank",
    );
    // One link for the line; the other evidence links are the portfolio's.
    expect(linked.container.querySelectorAll("a")).toHaveLength(1);
    expect(linked.container.querySelector("a")).not.toHaveAttribute("hreflang");
    linked.unmount();

    const text = render(
      <AwardLine award={{ event: "Event", year: 2024, place: "2nd place" }} />,
    );
    expect(text.container.textContent).toBe("Event · 2024 · 2nd place");
    expect(text.container.querySelector("a")).toBeNull();
  });

  it("hides the separators from assistive technology", () => {
    const { container } = render(<DotLine parts={["a", 2024]} />);

    expect(container.textContent).toBe("a · 2024");
    expect(container.querySelector('[aria-hidden="true"]').textContent).toBe(
      " · ",
    );
  });
});
