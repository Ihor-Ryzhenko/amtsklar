/**
 * Turns the wording of a deadline into a calendar date. The model only quotes the letter;
 * every date shown to the user is read or computed here.
 *
 * A period counts from the date of the letter, not from delivery: the legal deadline
 * usually ends a few days later, so the estimate errs on the early, safe side. Weekends
 * and public holidays do not move the end date yet.
 */

/** Dates are ISO strings (YYYY-MM-DD) throughout, so no time zone gets involved. */
export type Deadline =
  /** The letter names the date. */
  | { kind: "named"; date: string }
  /** Computed from a period such as "innerhalb von zwei Wochen". */
  | { kind: "estimate"; date: string; phrase: string }
  | { kind: "unknown" };

const MONTHS = [
  "jan",
  "feb",
  "mär|mar|maer",
  "apr",
  "mai",
  "jun",
  "jul",
  "aug",
  "sep",
  "okt",
  "nov",
  "dez",
];
const MONTH_NAME = String.raw`(januar|februar|märz|maerz|april|mai|juni|juli|august|september|oktober|november|dezember|jan|feb|mär|mar|apr|jun|jul|aug|sept?|okt|nov|dez)(?!\p{L})\.?`;
// The year follows the month directly; only a four-digit year may come after a space, so
// "am 20.02. 09:30 Uhr" is a date without a year, not 2009.
const NUMERIC_DATE = String.raw`(\d{1,2})\.\s?(\d{1,2})\.(?:(?:\s(?=\d{4}(?![\d:])))?(\d{4}|\d{2})(?![\d:]))?`;
const WORDED_DATE = String.raw`(\d{1,2})\.\s?${MONTH_NAME}(?:\s(\d{4})(?!\d))?`;
const DATE_SOURCE = String.raw`(?<![\d.])(?:${NUMERIC_DATE}|${WORDED_DATE})`;
const DATES = new RegExp(DATE_SOURCE, "giu");
const DATE = new RegExp(DATE_SOURCE, "iu");
// Words between a marker and its date: "bis spätestens Freitag, den 15.12.", "seit dem".
const FILLER = String.raw`(?:\s+(?:zum|am|spätestens|einschließlich|den|dem|Montag|Dienstag|Mittwoch|Donnerstag|Freitag|Samstag|Sonntag),?)*\s+$`;
// A date after these words is the deadline and wins over a period in the same quote.
const DEADLINE_MARKER = new RegExp(
  String.raw`(?:\bbis|\bspätestens|\bvor\s+dem)${FILLER}`,
  "iu",
);
// A date after these words lies in the past ("Ihr Antrag vom …") and is never a deadline.
const PAST_MARKER = new RegExp(String.raw`\b(?:vom|seit)${FILLER}`, "iu");

const NUMBER_WORDS: Readonly<Record<string, number>> = {
  ein: 1,
  eine: 1,
  einer: 1,
  eines: 1,
  einem: 1,
  zwei: 2,
  drei: 3,
  vier: 4,
  fünf: 5,
  sechs: 6,
  sieben: 7,
  acht: 8,
  neun: 9,
  zehn: 10,
  elf: 11,
  zwölf: 12,
  vierzehn: 14,
  dreißig: 30,
};
const PERIOD = new RegExp(
  String.raw`(?:innerhalb(?:\s+von)?|binnen|in\s+den\s+(?:nächsten|naechsten)|spätestens|Frist\s+von)\s+(\d{1,3}|${Object.keys(NUMBER_WORDS).join("|")})\s+(?:Kalender)?(Tag|Woche|Monat)(?:e|en|n|s)?\b`,
  "iu",
);

export function deadlineOf(
  event: { quote: string; date: string | null },
  letterDate: string | null,
): Deadline {
  const dates = datesIn(event.quote, letterDate);
  const deadline = dates.find((date) => date.role === "deadline");
  if (deadline) return { kind: "named", date: deadline.date };

  const period = PERIOD.exec(event.quote);
  if (period !== null) {
    // A date the model put next to a period was computed, not read: never show it.
    if (letterDate === null) return { kind: "unknown" };
    const count = NUMBER_WORDS[period[1].toLowerCase()] ?? Number(period[1]);
    const unit = period[2].toLowerCase();
    const date =
      unit === "monat"
        ? addMonths(letterDate, count)
        : addDays(letterDate, unit === "woche" ? count * 7 : count);
    return { kind: "estimate", date, phrase: period[0] };
  }

  // A plain date such as the day of an appointment: "am 20.02.2027 um 9:30 Uhr".
  const plain = dates.find((date) => date.role === "plain");
  if (plain) return { kind: "named", date: plain.date };

  // The quote names no date at all, e.g. it was cut short: the model's date is all there
  // is. Next to any date in the quote, even a past one ("Ihr Schreiben vom …") or one the
  // code cannot resolve ("31.02.", a day without a year and no letter date), the model's
  // date cannot be trusted.
  return event.date === null || DATE.test(event.quote)
    ? { kind: "unknown" }
    : { kind: "named", date: event.date };
}

/** The date of the letter, from its quote when the quote holds a full date. */
export function letterDateOf(
  field: { value: string; quote: string } | null,
): string | null {
  if (field === null) return null;
  // "Ihr Zeichen vom 01.01.2027, Datum: 03.02.2027": the earlier date is not the letter's.
  const own = datesIn(field.quote, null).find((date) => date.role !== "past");
  return own?.date ?? field.value;
}

interface QuotedDate {
  readonly date: string;
  readonly role: "deadline" | "plain" | "past";
}

/**
 * Every date the quote names, in order, with the role its preceding words give it. A date
 * without a year takes the first one on or after the letter date.
 */
function datesIn(quote: string, letterDate: string | null): QuotedDate[] {
  const dates: QuotedDate[] = [];
  for (const match of quote.matchAll(DATES)) {
    const date = toIso(match, letterDate);
    if (date === null) continue;
    const before = quote.slice(0, match.index);
    const role = DEADLINE_MARKER.test(before)
      ? "deadline"
      : PAST_MARKER.test(before)
        ? "past"
        : "plain";
    dates.push({ date, role });
  }
  return dates;
}

function toIso(match: RegExpMatchArray, letterDate: string | null) {
  // Groups of the branch that did not match are undefined.
  const [, numDay, numMonth, numYear, wordDay, monthName = "", wordYear] =
    match as (string | undefined)[];
  const day = Number(numDay ?? wordDay);
  const month = numMonth
    ? Number(numMonth)
    : MONTHS.findIndex((prefixes) =>
        prefixes
          .split("|")
          .some((prefix) => monthName.toLowerCase().startsWith(prefix)),
      ) + 1;
  const yearText = numYear ?? wordYear;

  if (yearText) {
    const year = Number(yearText.length === 2 ? `20${yearText}` : yearText);
    return valid(year, month, day) ? iso(year, month, day) : null;
  }
  if (letterDate === null) return null;
  const letterYear = Number(letterDate.slice(0, 4));
  for (const year of [letterYear, letterYear + 1]) {
    if (valid(year, month, day) && iso(year, month, day) >= letterDate) {
      return iso(year, month, day);
    }
  }
  return null;
}

function valid(year: number, month: number, day: number): boolean {
  return month >= 1 && month <= 12 && day >= 1 && day <= daysIn(year, month);
}

/** The day of the letter does not count: 14 days from 03.02. end on 17.02. */
function addDays(date: string, days: number): string {
  const [year, month, day] = parts(date);
  const end = new Date(Date.UTC(year, month - 1, day + days));
  return iso(end.getUTCFullYear(), end.getUTCMonth() + 1, end.getUTCDate());
}

/** Same day number N months later, or the last day of a shorter month. */
function addMonths(date: string, months: number): string {
  const [year, month, day] = parts(date);
  const index = year * 12 + (month - 1) + months;
  const endYear = Math.floor(index / 12);
  const endMonth = (index % 12) + 1;
  return iso(endYear, endMonth, Math.min(day, daysIn(endYear, endMonth)));
}

function daysIn(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function parts(date: string): [number, number, number] {
  const [year, month, day] = date.split("-").map(Number);
  return [year, month, day];
}

function iso(year: number, month: number, day: number): string {
  return `${String(year)}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
