import { screen } from "@testing-library/react";

/** Chooses `option` in the select labelled `name`, the way a visitor does. */
export async function pick(user, name, option) {
  await user.click(screen.getByRole("combobox", { name }));
  await user.click(screen.getByRole("option", { name: option }));
}
