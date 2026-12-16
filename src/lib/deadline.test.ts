import { describe, expect, test } from "vitest";
import { deadlineOf, letterDateOf } from "@/lib/deadline";

const LETTER_DATE = "2027-02-03";

function estimate(quote: string, letterDate: string = LETTER_DATE) {
  return deadlineOf({ quote, date: null }, letterDate);
}

describe("deadlineOf, periods counted from the letter date", () => {
  test.each([
    [
      "Bitte antworten Sie innerhalb von 14 Tagen.",
      "2027-02-17",
      "innerhalb von 14 Tagen",
    ],
    [
      "innerhalb von vierzehn Tagen nach Erhalt",
      "2027-02-17",
      "innerhalb von vierzehn Tagen",
    ],
    ["binnen zwei Wochen", "2027-02-17", "binnen zwei Wochen"],
    ["innerhalb einer Woche", "2027-02-10", "innerhalb einer Woche"],
    [
      "Senden Sie den Fragebogen innerhalb von drei Wochen zurück.",
      "2027-02-24",
      "innerhalb von drei Wochen",
    ],
    [
      "spätestens 10 Tage nach Zugang dieses Schreibens",
      "2027-02-13",
      "spätestens 10 Tage",
    ],
    [
      "in den nächsten 30 Kalendertagen",
      "2027-03-05",
      "in den nächsten 30 Kalendertagen",
    ],
    [
      "Widerspruch kann innerhalb eines Monats nach Bekanntgabe erhoben werden.",
      "2027-03-03",
      "innerhalb eines Monats",
    ],
    ["innerhalb von zwei Monaten", "2027-04-03", "innerhalb von zwei Monaten"],
    [
      "Wir setzen Ihnen eine Frist von 4 Wochen.",
      "2027-03-03",
      "Frist von 4 Wochen",
    ],
    ["BINNEN EINES MONATS", "2027-03-03", "BINNEN EINES MONATS"],
  ])("%s", (quote, date, phrase) => {
    expect(estimate(quote)).toEqual({ kind: "estimate", date, phrase });
  });

  test("a month ends on the last day of a shorter month", () => {
    expect(estimate("innerhalb eines Monats", "2027-01-31")).toMatchObject({
      date: "2027-02-28",
    });
    expect(estimate("innerhalb eines Monats", "2028-01-31")).toMatchObject({
      date: "2028-02-29",
    });
  });

  test("periods run into the next year", () => {
    expect(estimate("innerhalb von 14 Tagen", "2026-12-22")).toMatchObject({
      date: "2027-01-05",
    });
    expect(estimate("innerhalb eines Monats", "2026-12-15")).toMatchObject({
      date: "2027-01-15",
    });
  });

  test("takes the first period when the quote names two", () => {
    expect(
      estimate("innerhalb von 2 Wochen, Einwände binnen eines Monats"),
    ).toMatchObject({ date: "2027-02-17" });
  });

  test("cannot estimate without a letter date", () => {
    expect(
      deadlineOf({ quote: "binnen zwei Wochen", date: null }, null),
    ).toEqual({ kind: "unknown" });
  });

  test("does not count working days or a past period", () => {
    expect(estimate("innerhalb von 5 Werktagen")).toEqual({ kind: "unknown" });
    expect(estimate("Sie haben vor drei Wochen angerufen.")).toEqual({
      kind: "unknown",
    });
  });
});

describe("deadlineOf, dates named in the quote", () => {
  test.each([
    ["bis zum 15.03.2027", "2027-03-15"],
    ["bis spätestens 15. März 2027", "2027-03-15"],
    ["Bitte erscheinen Sie am Dienstag, 2.3.27, um 9:30 Uhr.", "2027-03-02"],
    ["bis zum 1. Sept. 2027 einreichen", "2027-09-01"],
  ])("%s", (quote, date) => {
    expect(estimate(quote)).toEqual({ kind: "named", date });
  });

  test("a date without a year is the next one on or after the letter date", () => {
    expect(estimate("bis zum 15.03.")).toEqual({
      kind: "named",
      date: "2027-03-15",
    });
    expect(estimate("bis zum 15.01.", "2026-12-20")).toEqual({
      kind: "named",
      date: "2027-01-15",
    });
  });

  test("does not read a time or a number after a date as its year", () => {
    expect(estimate("am 20.02. 09:30 Uhr")).toEqual({
      kind: "named",
      date: "2027-02-20",
    });
    expect(estimate("am 20.02.09:30 Uhr")).toEqual({
      kind: "named",
      date: "2027-02-20",
    });
    expect(estimate("bis 15.03. 14 Tage nach Erhalt")).toEqual({
      kind: "named",
      date: "2027-03-15",
    });
    expect(estimate("am 20.02. 2027 um 9:30 Uhr")).toEqual({
      kind: "named",
      date: "2027-02-20",
    });
  });

  test("prefers the date after 'bis' over the date of an earlier letter", () => {
    expect(
      estimate("zu Ihrem Antrag vom 12.01.2027 bitte bis zum 01.03.2027"),
    ).toEqual({ kind: "named", date: "2027-03-01" });
  });

  test("takes a period over the date of an earlier application", () => {
    expect(
      estimate(
        "Ihr Antrag vom 12.01.2027 – bitte innerhalb von zwei Wochen antworten",
      ),
    ).toEqual({
      kind: "estimate",
      date: "2027-02-17",
      phrase: "innerhalb von zwei Wochen",
    });
  });

  test("takes the 'bis' date over an earlier date after 'am'", () => {
    expect(
      estimate("Ihre Anfrage am 12.01.2027, bitte bis zum 01.03.2027"),
    ).toEqual({ kind: "named", date: "2027-03-01" });
  });

  test("never takes a past date as the deadline", () => {
    expect(estimate("Ihr Schreiben vom 12.01.2027")).toEqual({
      kind: "unknown",
    });
    expect(
      deadlineOf({ quote: "seit dem 01.01.2027", date: "2027-02-20" }, null),
    ).toEqual({ kind: "unknown" });
  });

  test("reads 'bis Freitag, den …'", () => {
    expect(
      estimate("Antrag vom 12.01.2027, bis Freitag, den 26.02.2027"),
    ).toEqual({ kind: "named", date: "2027-02-26" });
  });

  test("takes a named date over a period", () => {
    expect(
      estimate("innerhalb von zwei Wochen, spätestens bis 10.02.2027"),
    ).toEqual({ kind: "named", date: "2027-02-10" });
  });

  test("takes the quote's date over the model's date", () => {
    expect(
      deadlineOf({ quote: "bis zum 16.12.2026", date: "2026-12-15" }, null),
    ).toEqual({ kind: "named", date: "2026-12-16" });
  });

  test("takes the quote's period over a date the model computed", () => {
    expect(
      deadlineOf(
        { quote: "binnen zwei Wochen", date: "2027-02-20" },
        LETTER_DATE,
      ),
    ).toEqual({
      kind: "estimate",
      date: "2027-02-17",
      phrase: "binnen zwei Wochen",
    });
  });

  test("ignores the model's date next to a period it cannot count", () => {
    expect(
      deadlineOf({ quote: "binnen zwei Wochen", date: "2027-02-20" }, null),
    ).toEqual({ kind: "unknown" });
  });

  test("ignores the model's date next to a date the code cannot resolve", () => {
    expect(
      deadlineOf(
        { quote: "bis zum 31.02.2027", date: "2027-02-28" },
        LETTER_DATE,
      ),
    ).toEqual({ kind: "unknown" });
    expect(
      deadlineOf({ quote: "bis zum 15.03.", date: "2027-03-15" }, null),
    ).toEqual({ kind: "unknown" });
  });

  test("falls back to the model's date when the quote names none", () => {
    expect(
      deadlineOf({ quote: "Rückmeldung", date: "2027-02-20" }, null),
    ).toEqual({ kind: "named", date: "2027-02-20" });
  });

  test("does not read a word that starts like a month as a date", () => {
    expect(estimate("bis zum 5. Marktplatz")).toEqual({ kind: "unknown" });
    expect(estimate("am 3. Juniorpartner")).toEqual({ kind: "unknown" });
    expect(estimate("bis zum 5. Mär. 2027")).toEqual({
      kind: "named",
      date: "2027-03-05",
    });
  });

  test("skips dates that do not exist and amounts that look like dates", () => {
    expect(estimate("bis zum 31.02.2027")).toEqual({ kind: "unknown" });
    expect(estimate("1.312,40 Euro bis 14 Tage")).toEqual({ kind: "unknown" });
  });
});

describe("letterDateOf", () => {
  test("reads the date from the quote and falls back to the model's value", () => {
    expect(
      letterDateOf({ value: "2027-02-04", quote: "Fabelstadt, 03.02.2027" }),
    ).toBe("2027-02-03");
    expect(letterDateOf({ value: "2027-02-03", quote: "Datum: heute" })).toBe(
      "2027-02-03",
    );
    expect(letterDateOf({ value: "2027-02-03", quote: "03.02." })).toBe(
      "2027-02-03",
    );
    expect(
      letterDateOf({
        value: "2027-02-03",
        quote: "Ihr Zeichen vom 01.01.2027, Datum: 04.02.2027",
      }),
    ).toBe("2027-02-04");
    expect(
      letterDateOf({
        value: "2027-02-03",
        quote: "Ihr Zeichen vom 01.01.2027",
      }),
    ).toBe("2027-02-03");
    expect(letterDateOf(null)).toBe(null);
  });
});
