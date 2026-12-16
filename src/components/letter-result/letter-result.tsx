"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { de } from "@/i18n/de";
import { deadlineOf, letterDateOf } from "@/lib/deadline";
import type { ExtractOutcome } from "@/lib/extraction/request";
import type { Extraction } from "@/lib/extraction/schema";
import { MAX_LETTER_LENGTH } from "@/lib/letter-text";
import { findQuote, type QuoteSpan, quoteNamesAmount } from "@/lib/quotes";

const strings = de.letterResult;
const euros = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
});

/** The answer for the confirmed letter, or "sending" while it is on its way. */
export type ResultState = { status: "sending" } | ExtractOutcome;

interface LetterResultProps {
  /** The letter as the user entered it, before redaction. It never leaves the page. */
  readonly letter: string;
  /** Placeholders in the extraction are already filled back in. */
  readonly state: ResultState;
  readonly onRetry: () => void;
  readonly onBack: () => void;
}

/**
 * The extracted fields, each with its quote checked against the letter, and the letter
 * with those quotes marked.
 */
export function LetterResult({
  letter,
  state,
  onRetry,
  onBack,
}: LetterResultProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The result replaces the preview, so focus moves to its heading for screen readers.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const canRetry = state.status === "error" && state.error !== "too_long";

  return (
    <section className="flex w-full flex-col gap-4">
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="text-2xl font-semibold outline-none"
      >
        {strings.heading}
      </h2>
      <p role="status">{message(state)}</p>
      {state.status === "ok" ? (
        <Answer letter={letter} extraction={state.extraction} />
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onBack}
          className="rounded-md border border-neutral-700 px-4 py-2"
        >
          {strings.back}
        </button>
        {canRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-md bg-neutral-900 px-4 py-2 text-white"
          >
            {strings.retry}
          </button>
        ) : null}
      </div>
    </section>
  );
}

function message(state: ResultState): string {
  switch (state.status) {
    case "sending":
      return strings.sending;
    case "ok":
      return strings.done;
    case "not_official":
      return strings.notOfficial;
    case "error":
      return state.error === "too_long"
        ? strings.errors.too_long(MAX_LETTER_LENGTH.toLocaleString("de-DE"))
        : strings.errors[state.error];
  }
}

/** One quote and what the check found. */
interface Check {
  readonly id: string;
  readonly quote: string;
  readonly span: QuoteSpan | null;
  /**
   * Null when the quote stands in the letter and, for the amount, names the same amount
   * as the model's number.
   */
  readonly problem: "missing" | "amount" | null;
}

function check(
  letter: string,
  id: string,
  quote: string,
  euros?: number,
): Check {
  const span = findQuote(letter, quote);
  const problem =
    span === null
      ? "missing"
      : euros !== undefined && !quoteNamesAmount(quote, euros)
        ? "amount"
        : null;
  return { id: `quote-${id}`, quote, span, problem };
}

function Answer({
  letter,
  extraction,
}: {
  letter: string;
  extraction: Extraction;
}) {
  const { fields } = strings;
  const letterDate = letterDateOf(extraction.letterDate);
  const quoteOf = (id: string, field: { quote: string } | null) =>
    field && check(letter, id, field.quote);
  const checks = {
    sender: quoteOf("sender", extraction.sender),
    action: quoteOf("action", extraction.action),
    amount:
      extraction.amount &&
      check(letter, "amount", extraction.amount.quote, extraction.amount.euros),
    consequences: quoteOf("consequences", extraction.consequences),
    letterDate: quoteOf("letter-date", extraction.letterDate),
    events: extraction.events.map((event, index) =>
      check(letter, `event-${String(index)}`, event.quote),
    ),
  };
  const all = [
    checks.sender,
    checks.action,
    checks.amount,
    checks.consequences,
    checks.letterDate,
    ...checks.events,
  ].filter((item) => item !== null);

  return (
    <>
      <dl className="flex flex-col gap-3">
        <Field label={fields.sender} check={checks.sender}>
          {extraction.sender?.value}
        </Field>
        <Field label={fields.letterType} check={null}>
          {extraction.letterType && strings.letterTypes[extraction.letterType]}
        </Field>
        <Field label={fields.action} check={checks.action}>
          {extraction.action?.value}
        </Field>
        <Field label={fields.amount} check={checks.amount}>
          {extraction.amount && euros.format(extraction.amount.euros)}
        </Field>
        <Field label={fields.consequences} check={checks.consequences}>
          {extraction.consequences?.value}
        </Field>
        <Field label={fields.letterDate} check={checks.letterDate}>
          {letterDate && germanDate(letterDate)}
        </Field>
        <Field label={fields.events} check={null}>
          {extraction.events.length === 0 ? (
            strings.noEvents
          ) : (
            <ul className="flex list-disc flex-col gap-2 pl-5">
              {extraction.events.map((event, index) => {
                const deadline = when(event, letterDate);
                return (
                  <li key={index}>
                    <span>{`${event.kind}: ${event.what} – ${deadline ?? `„${event.quote}“`}`}</span>
                    <QuoteNote
                      check={checks.events[index]}
                      showQuote={deadline !== null}
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </Field>
      </dl>
      <p className="text-sm text-neutral-600">{strings.disclaimer}</p>
      <section className="flex flex-col gap-2">
        <h3 className="text-xl font-semibold">{strings.letterHeading}</h3>
        <p className="text-sm text-neutral-600">{strings.letterHint}</p>
        <MarkedLetter letter={letter} checks={all} />
      </section>
    </>
  );
}

function Field({
  label,
  check,
  children,
}: {
  label: string;
  check: Check | null;
  children: ReactNode;
}) {
  return (
    <div>
      <dt className="text-sm text-neutral-600">{label}</dt>
      <dd className="break-words">
        {children ?? strings.notStated}
        {check ? <QuoteNote check={check} showQuote /> : null}
      </dd>
    </div>
  );
}

/** The quote under a field: a link to its place in the letter, or why it is unchecked. */
function QuoteNote({ check, showQuote }: { check: Check; showQuote: boolean }) {
  const quote = showQuote ? `„${check.quote}“ ` : "";
  if (check.problem === null) {
    return (
      <span className="block text-sm text-neutral-600">
        {quote}
        <a href={`#${check.id}`} className="underline">
          {strings.quoteLink}
        </a>
      </span>
    );
  }
  return (
    <span className="block text-sm text-amber-900">
      {quote}
      <strong>{strings.notChecked}</strong>
      {`: ${check.problem === "missing" ? strings.quoteMissing : strings.amountMissing}`}
    </span>
  );
}

/**
 * The letter with every found quote marked. Quotes may overlap; each stretch of text is
 * marked once, and each quote has an anchor at its start for the link under its field.
 */
function MarkedLetter({
  letter,
  checks,
}: {
  letter: string;
  checks: readonly Check[];
}) {
  const found = checks.filter(
    (item): item is Check & { span: QuoteSpan } => item.span !== null,
  );
  const cuts = new Set([0, letter.length]);
  for (const { span } of found) {
    cuts.add(span.start);
    cuts.add(span.end);
  }
  const points = [...cuts].sort((a, b) => a - b);

  const nodes: ReactNode[] = [];
  points.slice(0, -1).forEach((start, index) => {
    const end = points[index + 1];
    for (const item of found) {
      if (item.span.start === start) {
        nodes.push(
          <span
            key={item.id}
            id={item.id}
            tabIndex={-1}
            className="scroll-mt-4 outline-none"
          />,
        );
      }
    }
    const segment = letter.slice(start, end);
    const marked = found.some(
      ({ span }) => span.start <= start && end <= span.end,
    );
    nodes.push(
      marked ? (
        <mark key={start} className="rounded-sm bg-yellow-200 text-inherit">
          {segment}
        </mark>
      ) : (
        segment
      ),
    );
  });

  return (
    <div className="rounded-md border border-neutral-500 p-3 break-words whitespace-pre-wrap">
      {nodes}
    </div>
  );
}

/**
 * The date the letter names, or the date computed from a period with that period next to
 * it; null for a wording the code cannot read, which is then shown as written.
 */
function when(
  event: Extraction["events"][number],
  letterDate: string | null,
): string | null {
  const deadline = deadlineOf(event, letterDate);
  if (deadline.kind === "unknown") return null;
  const date = germanDate(deadline.date);
  const day = event.kind === "Frist" ? strings.by(date) : strings.on(date);
  const time = event.time === null ? "" : `, ${strings.time(event.time)}`;
  const estimated =
    deadline.kind === "estimate"
      ? ` (${strings.estimated(deadline.phrase)})`
      : "";
  return `${day}${time}${estimated}`;
}

/** 2026-12-15 → 15.12.2026, without a Date object and its time zone. */
function germanDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-");
  return `${day}.${month}.${year}`;
}
