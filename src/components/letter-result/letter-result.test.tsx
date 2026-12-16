import { render, screen, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import type { Extraction } from "@/lib/extraction/schema";
import { LetterResult, type ResultState } from "./letter-result";

// Invented letter.
const LETTER = [
  "Musterkasse · Geschäftsstelle Nord",
  "Fabelstadt, 03.02.2027",
  "",
  "bitte senden Sie uns den Fragebogen zurück,",
  "innerhalb von drei Wochen. Der Beitrag beträgt",
  "1.312,40 Euro. Beratung am 20.02.2027 um 9:30 Uhr.",
  "Den Nachweis bitte bis zum 01.03.2027.",
].join("\n");

const EXTRACTION: Extraction = {
  official: true,
  sender: { value: "Musterkasse", quote: "Musterkasse" },
  letterType: "health_insurance",
  action: {
    value: "Den Fragebogen zurückschicken.",
    quote: "senden Sie uns den Fragebogen zurück",
  },
  amount: { euros: 1312.4, quote: "Der Beitrag beträgt 1.312,40 Euro" },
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
  const view = render(
    <LetterResult
      letter={LETTER}
      state={state}
      onRetry={vi.fn()}
      onBack={vi.fn()}
    />,
  );
  return view.container;
}

function field(label: string): HTMLElement {
  const term = screen.getByText(label, { selector: "dt" });
  return term.nextElementSibling as HTMLElement;
}

/** The first line of a field, without the note about its quote. */
function value(label: string): string {
  return field(label).firstChild?.textContent ?? "";
}

function events(): string[] {
  return within(field("Fristen und Termine"))
    .getAllByRole("listitem")
    .map((item) => item.firstChild?.textContent ?? "");
}

describe("LetterResult", () => {
  test("lists the fields in German formats", () => {
    show({ status: "ok", extraction: EXTRACTION });

    expect(screen.getByRole("status").textContent).toBe(
      "Die Auswertung ist fertig.",
    );
    expect(value("Absender")).toBe("Musterkasse");
    expect(value("Art des Briefs")).toBe("Krankenkasse");
    expect(value("Was Sie tun sollen")).toBe("Den Fragebogen zurückschicken.");
    expect(value("Betrag")).toBe("1.312,40 €");
    expect(value("Wenn Sie die Frist versäumen")).toBe(
      "Im Brief nicht genannt",
    );
    expect(value("Datum des Briefs")).toBe("03.02.2027");
    expect(events()).toEqual([
      "Frist: Fragebogen zurückschicken – bis 24.02.2027 (geschätzt ab Briefdatum: „innerhalb von drei Wochen“)",
      "Termin: Beratung in der Geschäftsstelle – am 20.02.2027, 09:30 Uhr",
      "Frist: Nachweis einreichen – bis 01.03.2027",
    ]);
  });

  test("links every quote found in the letter to its marked place", () => {
    const container = show({ status: "ok", extraction: EXTRACTION });

    const links = screen.getAllByRole("link", { name: "Stelle im Brief" });
    expect(links).toHaveLength(7);
    for (const link of links) {
      const id = link.getAttribute("href")?.slice(1) ?? "";
      const anchor = container.querySelector(`[id="${id}"]`);
      expect(anchor?.nextElementSibling?.tagName).toBe("MARK");
    }
    expect(screen.queryByText(/nicht geprüft/)).toBe(null);

    const marked = Array.from(container.querySelectorAll("mark"), (mark) =>
      mark.textContent.replace(/\s+/g, " "),
    );
    expect(marked).toEqual([
      "Musterkasse",
      "03.02.2027",
      "senden Sie uns den Fragebogen zurück",
      "innerhalb von drei Wochen",
      "Der Beitrag beträgt 1.312,40 Euro",
      "am 20.02.2027 um 9:30 Uhr",
      "bis zum 01.03.2027",
    ]);
  });

  test("marks a field 'nicht geprüft' when its quote is not in the letter", () => {
    show({
      status: "ok",
      extraction: {
        ...EXTRACTION,
        action: {
          value: "Den Fragebogen zurückschicken.",
          quote: "schicken Sie den Fragebogen zurück",
        },
        events: [{ ...EXTRACTION.events[2], quote: "bis zum 02.03.2027" }],
      },
    });

    for (const label of ["Was Sie tun sollen", "Fristen und Termine"]) {
      expect(field(label).textContent).toContain(
        "nicht geprüft: Diese Stelle steht so nicht im Brief.",
      );
    }
    expect(field("Absender").textContent).not.toContain("nicht geprüft");
  });

  test("marks the amount 'nicht geprüft' when its quote names another amount", () => {
    show({
      status: "ok",
      extraction: {
        ...EXTRACTION,
        amount: { euros: 1312, quote: "Der Beitrag beträgt 1.312,40 Euro" },
      },
    });

    expect(field("Betrag").textContent).toContain(
      "nicht geprüft: Dieser Betrag steht so nicht an dieser Stelle im Brief.",
    );
  });

  test("shows a wording without a date once, under its event", () => {
    show({ status: "ok", extraction: { ...EXTRACTION, letterDate: null } });

    expect(value("Datum des Briefs")).toBe("Im Brief nicht genannt");
    const first = within(field("Fristen und Termine")).getAllByRole(
      "listitem",
    )[0];
    expect(first.textContent).toBe(
      "Frist: Fragebogen zurückschicken – „innerhalb von drei Wochen“Stelle im Brief",
    );
  });

  test("says that it is no legal advice", () => {
    show({ status: "ok", extraction: EXTRACTION });

    expect(
      screen.getByText(
        "Amtsklar erklärt den Brief, ersetzt aber keine Rechtsberatung.",
      ),
    ).toBeDefined();
  });

  test("says so when the letter names no deadline or appointment", () => {
    show({ status: "ok", extraction: { ...EXTRACTION, events: [] } });

    expect(value("Fristen und Termine")).toBe(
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
    expect(screen.queryByText("Ihr Brief")).toBe(null);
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
