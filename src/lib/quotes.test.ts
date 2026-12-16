import { describe, expect, test } from "vitest";
import { findQuote, quoteNamesAmount } from "@/lib/quotes";

// Invented letter.
const LETTER = [
  "Musterkasse · Geschäftsstelle Nord",
  "Fabelstadt, 03.02.2027",
  "",
  "bitte senden Sie uns den beiliegenden Fragebogen",
  "innerhalb von drei Wochen ausgefüllt zurück.",
  "Der Beitrag beträgt 1.312,40 € (Az. [CASE_NO_1]).",
].join("\n");

function quoted(quote: string): string | null {
  const span = findQuote(LETTER, quote);
  return span && LETTER.slice(span.start, span.end);
}

describe("findQuote", () => {
  test("finds a quote word for word", () => {
    expect(quoted("Fabelstadt, 03.02.2027")).toBe("Fabelstadt, 03.02.2027");
  });

  test("treats a line break in the letter like a space in the quote", () => {
    expect(quoted("Fragebogen innerhalb von drei Wochen")).toBe(
      "Fragebogen\ninnerhalb von drei Wochen",
    );
    expect(quoted("  Fragebogen   innerhalb\tvon drei Wochen ")).toBe(
      "Fragebogen\ninnerhalb von drei Wochen",
    );
  });

  test("does not find a paraphrase, another case or other quotation marks", () => {
    expect(quoted("innerhalb von 3 Wochen")).toBe(null);
    expect(quoted("Innerhalb von drei Wochen")).toBe(null);
    expect(quoted("Fragebogen innerhalb")).not.toBe(null);
    expect(quoted("Fragebogeninnerhalb")).toBe(null);
  });

  test("does not find a placeholder the model made up", () => {
    expect(quoted("(Az. [CASE_NO_1])")).toBe("(Az. [CASE_NO_1])");
    expect(quoted("(Az. [CASE_NO_9])")).toBe(null);
  });

  test("treats characters with a meaning in patterns as plain text", () => {
    expect(quoted("1.312,40 € (Az.")).toBe("1.312,40 € (Az.");
    expect(quoted("1x312,40")).toBe(null);
  });

  test("finds nothing for an empty quote", () => {
    expect(findQuote(LETTER, "  \n ")).toBe(null);
  });
});

describe("quoteNamesAmount", () => {
  test.each([
    ["Der Beitrag beträgt 1.312,40 €", 1312.4],
    ["insgesamt 1312,40 Euro", 1312.4],
    ["48,50 EUR", 48.5],
    ["48,5 EUR", 48.5],
    ["eine Gebühr von 50 Euro", 50],
    ["50,- €", 50],
    ["EUR 18,36 monatlich", 18.36],
  ])("%s names %d", (quote, euros) => {
    expect(quoteNamesAmount(quote, euros)).toBe(true);
  });

  test.each([
    ["Der Beitrag beträgt 1.312,40 €", 1312],
    ["Der Beitrag beträgt 1.312,40 €", 131240],
    ["bis zum 15.12.2026 zahlen", 15.12],
    ["Kundennummer 4850", 48.5],
    ["kein Betrag", 0],
  ])("%s does not name %d", (quote, euros) => {
    expect(quoteNamesAmount(quote, euros)).toBe(false);
  });
});
