import { describe, expect, it } from "vitest";
import { restoreExtraction } from "@/lib/extraction/restore";
import type { Extraction } from "@/lib/extraction/schema";

const ORIGINALS = new Map([
  ["[NAME_1]", "Erika Beispiel"],
  ["[IBAN_1]", "DE89 3704 0044 0532 0130 00"],
  ["[HIDDEN_1]", "Paula"],
]);

const ANSWER: Extraction = {
  official: true,
  sender: { value: "Musterkasse", quote: "Musterkasse für [NAME_1]" },
  letterType: "health_insurance",
  action: {
    value: "Den Fragebogen für [HIDDEN_1] zurückschicken.",
    quote: "Fragebogen für [HIDDEN_1]",
  },
  amount: { euros: 48.5, quote: "48,50 € auf [IBAN_1]" },
  consequences: {
    value: "[NAME_1] verliert den Zuschuss.",
    quote: "entfällt der Zuschuss für [NAME_1]",
  },
  letterDate: { value: "2027-02-03", quote: "03.02.2027" },
  events: [
    {
      kind: "Frist",
      what: "Fragebogen für [HIDDEN_1] senden",
      quote: "[NAME_1] bis zum 24.02.2027",
      date: "2027-02-24",
      time: null,
    },
  ],
};

describe("restoreExtraction", () => {
  it("fills the original values into every text field", () => {
    const restored = restoreExtraction(ANSWER, ORIGINALS);

    expect(restored.sender?.quote).toBe("Musterkasse für Erika Beispiel");
    expect(restored.action).toEqual({
      value: "Den Fragebogen für Paula zurückschicken.",
      quote: "Fragebogen für Paula",
    });
    expect(restored.amount).toEqual({
      euros: 48.5,
      quote: "48,50 € auf DE89 3704 0044 0532 0130 00",
    });
    expect(restored.consequences?.value).toBe(
      "Erika Beispiel verliert den Zuschuss.",
    );
    expect(restored.events[0]).toEqual({
      ...ANSWER.events[0],
      what: "Fragebogen für Paula senden",
      quote: "Erika Beispiel bis zum 24.02.2027",
    });
    expect(JSON.stringify(restored)).not.toMatch(/\[[A-Z_]+_\d+\]/);
  });

  it("keeps empty fields and leaves the answer it was given unchanged", () => {
    const empty: Extraction = {
      ...ANSWER,
      sender: null,
      action: null,
      amount: null,
      consequences: null,
      letterDate: null,
      events: [],
    };
    const before = JSON.stringify(ANSWER);

    expect(restoreExtraction(empty, ORIGINALS)).toEqual(empty);
    restoreExtraction(ANSWER, ORIGINALS);
    expect(JSON.stringify(ANSWER)).toBe(before);
  });
});
