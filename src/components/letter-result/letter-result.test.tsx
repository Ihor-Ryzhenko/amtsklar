import { render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import type { Extraction } from "@/lib/extraction/schema";
import { LetterResult, type ResultState } from "./letter-result";

const EXTRACTION: Extraction = {
  official: true,
  sender: { value: "Musterkasse", quote: "Musterkasse" },
  letterType: "health_insurance",
  action: {
    value: "Den Fragebogen zurückschicken.",
    quote: "senden Sie uns den Fragebogen zurück",
  },
  amount: { euros: 1312.4, quote: "1.312,40 Euro" },
  consequences: null,
  letterDate: { value: "2027-02-03", quote: "03.02.2027" },
  events: [
    {
      kind: "Frist",
      what: "Fragebogen zurückschicken",
      quote: "innerhalb von drei Wochen",
      date: null,
      time: null,
    },
    {
      kind: "Termin",
      what: "Beratung in der Geschäftsstelle",
      quote: "am 20.02.2027 um 9:30 Uhr",
      date: "2027-02-20",
      time: "09:30",
    },
    {
      kind: "Frist",
      what: "Nachweis einreichen",
      quote: "bis zum 01.03.2027",
      date: "2027-03-01",
      time: null,
    },
  ],
};

function show(state: ResultState) {
  const onRetry = vi.fn();
  render(<LetterResult state={state} onRetry={onRetry} onBack={vi.fn()} />);
  return { onRetry };
}

function field(label: string): string {
  const term = screen.getByText(label, { selector: "dt" });
  return term.nextElementSibling?.textContent ?? "";
}

describe("LetterResult", () => {
  test("lists the fields in German formats", () => {
    show({ status: "ok", extraction: EXTRACTION });

    expect(screen.getByRole("status").textContent).toBe(
      "Die Auswertung ist fertig.",
    );
    expect(field("Absender")).toBe("Musterkasse");
    expect(field("Art des Briefs")).toBe("Krankenkasse");
    expect(field("Was Sie tun sollen")).toBe("Den Fragebogen zurückschicken.");
    expect(field("Betrag")).toBe("1.312,40 €");
    expect(field("Wenn Sie die Frist versäumen")).toBe(
      "Im Brief nicht genannt",
    );
    expect(field("Datum des Briefs")).toBe("03.02.2027");

    const events = within(
      screen.getByText("Fristen und Termine").nextElementSibling as HTMLElement,
    ).getAllByRole("listitem");
    expect(events.map((item) => item.textContent)).toEqual([
      "Frist: Fragebogen zurückschicken – bis 24.02.2027 (geschätzt ab Briefdatum: „innerhalb von drei Wochen“)",
      "Termin: Beratung in der Geschäftsstelle – am 20.02.2027, 09:30 Uhr",
      "Frist: Nachweis einreichen – bis 01.03.2027",
    ]);
  });

  test("shows the wording when no date can be read from it", () => {
    show({
      status: "ok",
      extraction: { ...EXTRACTION, letterDate: null },
    });

    expect(field("Datum des Briefs")).toBe("Im Brief nicht genannt");
    expect(screen.getAllByRole("listitem")[0].textContent).toBe(
      "Frist: Fragebogen zurückschicken – „innerhalb von drei Wochen“",
    );
  });

  test("says so when the letter names no deadline or appointment", () => {
    show({ status: "ok", extraction: { ...EXTRACTION, events: [] } });

    expect(field("Fristen und Termine")).toBe(
      "Keine Fristen oder Termine gefunden.",
    );
  });

  test("shows the waiting message and nothing to retry yet", () => {
    show({ status: "sending" });

    expect(screen.getByRole("status").textContent).toMatch(/wird ausgewertet/);
    expect(screen.queryByRole("button", { name: "Erneut versuchen" })).toBe(
      null,
    );
    expect(
      screen.getByRole("button", { name: "Zurück zur Vorschau" }),
    ).toBeDefined();
  });

  test("offers no retry when sending the same text again cannot help", () => {
    show({ status: "error", error: "too_long" });
    expect(screen.getByRole("status").textContent).toMatch(
      /länger als 20\.000 Zeichen/,
    );
    expect(screen.queryByRole("button", { name: "Erneut versuchen" })).toBe(
      null,
    );
  });
});
