import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import {
  applyChoices,
  type Choices,
  findSensitive,
  redact,
} from "@/lib/redaction";
import { LetterPreview } from "./letter-preview";

// Invented letter.
const TEXT =
  "Sehr geehrter Herr Mustermann,\nTel. 030 1234567 oder 030 1234567.\nLukas kommt mit.";

function renderPreview(choices: Choices = { hidden: [], revealed: [] }) {
  const matches = applyChoices(TEXT, findSensitive(TEXT), choices);
  const handlers = {
    onHide: vi.fn(),
    onUnhide: vi.fn(),
    onReveal: vi.fn(),
    onBack: vi.fn(),
    onConfirm: vi.fn(),
  };
  render(
    <LetterPreview
      text={TEXT}
      matches={matches}
      redaction={redact(TEXT, matches)}
      {...handlers}
    />,
  );
  return handlers;
}

function word(value: string): HTMLElement {
  return screen.getByText(value, { selector: "[data-word]" });
}

describe("LetterPreview", () => {
  test("moves focus to its heading", () => {
    renderPreview();

    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Vorschau" }),
    );
  });

  test("marks each redacted value with its placeholder and sums them up", () => {
    renderPreview();

    expect(
      screen.getAllByRole("button", {
        name: "030 1234567, geschwärzt als [PHONE_1]. Schwärzung aufheben",
      }),
    ).toHaveLength(2);
    expect(
      screen.getByRole("button", {
        name: "Mustermann, geschwärzt als [NAME_1]. Schwärzung aufheben",
      }),
    ).toBeDefined();
    expect(screen.getByText("Geschwärzt: Name (1), Telefon (1)")).toBeDefined();
  });

  test("shows exactly the text that would be sent", () => {
    renderPreview();

    fireEvent.click(screen.getByRole("checkbox", { name: "So wird gesendet" }));

    expect(
      screen.getByText(/Herr \[NAME_1\],\s+Tel\. \[PHONE_1\] oder \[PHONE_1\]/),
    ).toBeDefined();
  });

  test("hides a word the user taps", () => {
    const { onHide } = renderPreview();

    fireEvent.click(word("Lukas"));

    expect(onHide).toHaveBeenCalledWith("Lukas");
  });

  test("hides a phrase typed into the field", () => {
    const { onHide } = renderPreview();
    const field = screen.getByRole("textbox", {
      name: "Weiteres Wort schwärzen",
    });

    fireEvent.change(field, { target: { value: "  kommt mit " } });
    fireEvent.click(screen.getByRole("button", { name: "Schwärzen" }));

    expect(onHide).toHaveBeenCalledWith("kommt mit");
    expect(field).toHaveProperty("value", "");
  });

  test("says so when the typed phrase is not in the letter", () => {
    const { onHide } = renderPreview();

    fireEvent.change(
      screen.getByRole("textbox", { name: "Weiteres Wort schwärzen" }),
      { target: { value: "Lucas" } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Schwärzen" }));

    expect(onHide).not.toHaveBeenCalled();
    expect(screen.getByText("„Lucas“ kommt im Brief nicht vor.")).toBeDefined();
  });

  test("undoes the user's own hiding without asking", () => {
    const { onUnhide, onReveal } = renderPreview({
      hidden: ["Lukas"],
      revealed: [],
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Lukas, geschwärzt als [HIDDEN_1]. Schwärzung aufheben",
      }),
    );

    expect(onUnhide).toHaveBeenCalledWith("Lukas");
    expect(onReveal).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("asks before revealing a value and names every occurrence", () => {
    const { onReveal } = renderPreview();

    fireEvent.click(
      screen.getAllByRole("button", { name: /^030 1234567, geschwärzt/ })[0],
    );

    expect(
      screen.getByRole("dialog", { name: "Schwärzung aufheben?" }),
    ).toBeDefined();
    expect(
      screen.getByText(
        "„030 1234567“ wird dann an allen 2 Stellen an das Sprachmodell gesendet.",
      ),
    ).toBeDefined();
    expect(onReveal).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Aufheben" }));

    expect(onReveal).toHaveBeenCalledWith("phone", "030 1234567");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  test("reveals nothing when the user cancels", () => {
    const { onReveal } = renderPreview();

    fireEvent.click(
      screen.getByRole("button", { name: /^Mustermann, geschwärzt/ }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Abbrechen" }));

    expect(onReveal).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
