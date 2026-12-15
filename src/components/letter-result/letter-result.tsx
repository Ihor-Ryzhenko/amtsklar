"use client";

import { type ReactNode, useEffect, useRef } from "react";
import { de } from "@/i18n/de";
import { deadlineOf, letterDateOf } from "@/lib/deadline";
import type { ExtractOutcome } from "@/lib/extraction/request";
import type { Extraction } from "@/lib/extraction/schema";
import { MAX_LETTER_LENGTH } from "@/lib/letter-text";

const strings = de.letterResult;
const euros = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
});

/** The answer for the confirmed letter, or "sending" while it is on its way. */
export type ResultState = { status: "sending" } | ExtractOutcome;

interface LetterResultProps {
  /** Placeholders in the extraction are already filled back in. */
  readonly state: ResultState;
  readonly onRetry: () => void;
  readonly onBack: () => void;
}

/** A plain list of the extracted fields; quotes and computed deadlines come later. */
export function LetterResult({ state, onRetry, onBack }: LetterResultProps) {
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
      {state.status === "ok" ? <Fields extraction={state.extraction} /> : null}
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

function Fields({ extraction }: { extraction: Extraction }) {
  const { fields } = strings;
  const letterDate = letterDateOf(extraction.letterDate);
  return (
    <dl className="flex flex-col gap-3">
      <Field label={fields.sender}>{extraction.sender?.value}</Field>
      <Field label={fields.letterType}>
        {extraction.letterType && strings.letterTypes[extraction.letterType]}
      </Field>
      <Field label={fields.action}>{extraction.action?.value}</Field>
      <Field label={fields.amount}>
        {extraction.amount && euros.format(extraction.amount.euros)}
      </Field>
      <Field label={fields.consequences}>
        {extraction.consequences?.value}
      </Field>
      <Field label={fields.letterDate}>
        {letterDate && germanDate(letterDate)}
      </Field>
      <Field label={fields.events}>
        {extraction.events.length === 0 ? (
          strings.noEvents
        ) : (
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {extraction.events.map((event, index) => (
              <li key={index}>
                {`${event.kind}: ${event.what} – ${when(event, letterDate)}`}
              </li>
            ))}
          </ul>
        )}
      </Field>
    </dl>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-neutral-600">{label}</dt>
      <dd className="break-words">{children ?? strings.notStated}</dd>
    </div>
  );
}

/**
 * The date the letter names, or the date computed from a period with that period next to
 * it. A wording the code cannot read is shown as written.
 */
function when(
  event: Extraction["events"][number],
  letterDate: string | null,
): string {
  const deadline = deadlineOf(event, letterDate);
  if (deadline.kind === "unknown") return `„${event.quote}“`;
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
