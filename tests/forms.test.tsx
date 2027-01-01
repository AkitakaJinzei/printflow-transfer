// @vitest-environment jsdom
import React from "react";
import { it, expect } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { Sender } from "../apps/web/src/Forms";
import { Session } from "../apps/web/src/session";
it("U4 sender disables empty batch and exposes editable defaults", () => {
  const s = new Session(() => undefined);
  s.room = {
    code: "12345678",
    name: "Shop",
    expires: 5000,
    limits: { file: 100, batch: 100, chunk: 1024 },
  };
  const ui = render(<Sender s={s} />);
  expect(ui.getByText("Request transfer").hasAttribute("disabled")).toBe(true);
  fireEvent.change(ui.getByLabelText("Copies"), { target: { value: "3" } });
  expect((ui.getByLabelText("Copies") as HTMLInputElement).value).toBe("3");
});
