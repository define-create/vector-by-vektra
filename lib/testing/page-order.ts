// For tests only: checks shared by the signed-out pages' tests (#126-#128).

import { screen } from "@testing-library/react";

/** Each element comes after the one before it in the page. */
export function expectInOrder(els: HTMLElement[]) {
  for (let i = 1; i < els.length; i++) {
    expect(els[i - 1].compareDocumentPosition(els[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
}

/** The top bar has no Back, as a link or a button. */
export function expectNoBack() {
  expect(screen.queryByRole("link", { name: "Back" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
}
