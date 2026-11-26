import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";
import { LetterFlow } from "./letter-flow";

// Invented letter. Every value in PERSONAL must be gone from what is sent.
const LETTER = [
  "Jobcenter Musterstadt · Postfach 10 20 30 · 12340 Musterstadt",
  "Herrn",
  "Max Mustermann",
  "Musterstraße 12",
  "12345 Musterstadt",
  "Kundennummer: 123D456789",
  "Sehr geehrter Herr Mustermann,",
  "bitte reichen Sie die Kontoauszüge zu DE89 3704 0044 0532 0130 00 und die",
  "Geburtsurkunde von Lukas bis zum 15.12.2026 ein.",
  "Rückfragen: Telefon 030 1234567, E-Mail max.mustermann@example.de",
].join("\n");

const PERSONAL = [
  "Mustermann",
  "Musterstraße 12",
  "12345 Musterstadt",
  "123D456789",
  "DE89 3704 0044 0532 0130 00",
  "max.mustermann@example.de",
];

function enterLetter(text: string) {
  fireEvent.change(screen.getByRole("textbox", { name: "Text des Briefs" }), {
    target: { value: text },
  });
}

function click(name: string | RegExp) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function sentText(): string {
  const heading = screen.getByRole("heading", { name: "Bestätigt" });
  return heading.parentElement?.querySelector("pre")?.textContent ?? "";
}

describe("LetterFlow", () => {
  test("goes to the preview only with a letter of allowed length", () => {
    render(<LetterFlow />);
    const next = screen.getByRole("button", { name: "Weiter zur Vorschau" });
    expect(next).toHaveProperty("disabled", true);

    enterLetter("   ");
    expect(next).toHaveProperty("disabled", true);

    enterLetter("a".repeat(20_001));
    expect(next).toHaveProperty("disabled", true);

    enterLetter(LETTER);
    expect(next).toHaveProperty("disabled", false);
  });

  test("sends no personal value, no hidden word and the revealed value", () => {
    render(<LetterFlow />);
    enterLetter(LETTER);
    click("Weiter zur Vorschau");

    fireEvent.click(screen.getByText("Lukas", { selector: "[data-word]" }));
    click(/^030 1234567, geschwärzt/);
    click("Aufheben");
    click("Bestätigen und senden");

    const sent = sentText();
    for (const value of [...PERSONAL, "Lukas"]) {
      expect(sent).not.toContain(value);
    }
    expect(sent).toContain("Telefon 030 1234567");
    expect(sent).toContain("Geburtsurkunde von [HIDDEN_1] bis zum 15.12.2026");
    expect(sent).toContain("Jobcenter Musterstadt ·");
  });

  test("keeps a value redacted when the user cancels the reveal", () => {
    render(<LetterFlow />);
    enterLetter(LETTER);
    click("Weiter zur Vorschau");

    click(/^030 1234567, geschwärzt/);
    click("Abbrechen");
    click("Bestätigen und senden");

    expect(sentText()).not.toContain("030 1234567");
  });

  test("keeps the user's choices after going back and editing the letter", () => {
    render(<LetterFlow />);
    enterLetter(LETTER);
    click("Weiter zur Vorschau");
    fireEvent.click(screen.getByText("Lukas", { selector: "[data-word]" }));
    click(/^030 1234567, geschwärzt/);
    click("Aufheben");

    click("Zurück");
    enterLetter(`${LETTER}\nLukas ist 7 Jahre alt.`);
    click("Weiter zur Vorschau");
    click("Bestätigen und senden");

    const sent = sentText();
    expect(sent).not.toContain("Lukas");
    expect(sent).toContain("[HIDDEN_1] ist 7 Jahre alt.");
    expect(sent).toContain("Telefon 030 1234567");
  });

  test("lets the user undo hiding a word", () => {
    render(<LetterFlow />);
    enterLetter(LETTER);
    click("Weiter zur Vorschau");

    fireEvent.click(screen.getByText("Lukas", { selector: "[data-word]" }));
    click(/^Lukas, geschwärzt/);
    click("Bestätigen und senden");

    expect(sentText()).toContain("Geburtsurkunde von Lukas");
  });

  test("returns from the confirmation to the preview", () => {
    render(<LetterFlow />);
    enterLetter(LETTER);
    click("Weiter zur Vorschau");
    click("Bestätigen und senden");

    click("Zurück zur Vorschau");

    expect(screen.getByRole("heading", { name: "Vorschau" })).toBeDefined();
  });
});
