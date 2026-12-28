// The design system's select in React: our own button and list, with the
// value, the form and the validation still on a native <select>.
import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { expect, it, vi } from "vitest";
import { Select } from "../../../src/components/select";
import { pick } from "./pick.js";

function Form({ onChange = () => {}, onSubmit = () => {} }) {
  const [value, setValue] = useState("");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(Object.fromEntries(new FormData(event.target)));
      }}
    >
      <label htmlFor="kind">Kind</label>
      <Select
        id="kind"
        name="kind"
        required
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          onChange(event.target.value);
        }}
      >
        <option value="">Choose one</option>
        <option value="web">Web app</option>
        <option value="mobile">Mobile app</option>
        <option value="old" disabled>
          Old app
        </option>
        <option value="other">Other</option>
      </Select>
      <button type="button" onClick={() => setValue("")}>
        Clear
      </button>
      <button>Send</button>
    </form>
  );
}
const box = () => screen.getByRole("combobox", { name: "Kind" });
const active = () =>
  document.getElementById(box().getAttribute("aria-activedescendant"));

it("shows one combobox; the native select is out of the tab order and the accessibility tree", async () => {
  const { container } = render(<Form />);
  expect(box().tagName).toBe("BUTTON");
  expect(box()).toHaveTextContent("Choose one");
  const native = document.getElementById("kind");
  expect(native).toHaveAttribute("aria-hidden", "true");
  expect(native.tabIndex).toBe(-1);
  await userEvent.click(box());
  const { violations } = await axe.run(container, {
    rules: { "color-contrast": { enabled: false } },
  });
  expect(violations.map((violation) => violation.id)).toEqual([]);
});

it("picks with the mouse: one change, the value goes out with the form", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  const onSubmit = vi.fn();
  render(<Form onChange={onChange} onSubmit={onSubmit} />);
  await pick(user, "Kind", "Mobile app");
  expect(onChange.mock.calls).toEqual([["mobile"]]);
  expect(box()).toHaveTextContent("Mobile app");
  expect(box()).toHaveAttribute("aria-expanded", "false");
  await user.click(screen.getByRole("button", { name: "Send" }));
  expect(onSubmit).toHaveBeenCalledWith({ kind: "mobile" });
});

it("picks with the keyboard, skips a disabled option, and Escape changes nothing", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<Form onChange={onChange} />);
  await user.tab();
  expect(box()).toHaveFocus();
  // The empty first option is the placeholder, not a choice.
  await user.keyboard("{ArrowDown}");
  expect(active()).toHaveTextContent("Web app");
  await user.keyboard("{ArrowDown}{ArrowDown}");
  expect(active()).toHaveTextContent("Other");
  await user.keyboard("{Escape}");
  expect(box()).toHaveAttribute("aria-expanded", "false");
  expect(onChange).not.toHaveBeenCalled();
  await user.keyboard("m{Enter}");
  expect(onChange.mock.calls).toEqual([["mobile"]]);
  expect(box()).toHaveFocus();
});

it("leaves an unanswered field unanswered: opening it and moving on picks nothing", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<Form onChange={onChange} />);
  await user.click(box());
  expect(box()).not.toHaveAttribute("aria-activedescendant");
  await user.keyboard("{Enter}");
  await user.tab();
  expect(box()).toHaveAttribute("aria-expanded", "false");
  expect(onChange).not.toHaveBeenCalled();
});

it("closes on a second click and shows the value React kept", async () => {
  const user = userEvent.setup();
  render(
    <Select aria-label="Fixed" value="a" onChange={() => {}}>
      <option value="a">One</option>
      <option value="b">Two</option>
    </Select>,
  );
  const fixed = screen.getByRole("combobox", { name: "Fixed" });
  await user.click(fixed);
  await user.click(fixed);
  expect(fixed).toHaveAttribute("aria-expanded", "false");
  await pick(user, "Fixed", "Two");
  expect(fixed).toHaveTextContent("One");
});

it("does not pick a disabled option", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<Form onChange={onChange} />);
  await pick(user, "Kind", "Old app");
  expect(onChange).not.toHaveBeenCalled();
});

it("follows a value React sets, moves label clicks to the button, and cleans up", async () => {
  const user = userEvent.setup();
  const { unmount } = render(<Form />);
  await pick(user, "Kind", "Web app");
  await user.click(screen.getByRole("button", { name: "Clear" }));
  expect(box()).toHaveTextContent("Choose one");
  await user.click(screen.getByText("Kind"));
  expect(box()).toHaveFocus();
  unmount();
  expect(document.querySelector(".c-select__list")).toBeNull();
});
