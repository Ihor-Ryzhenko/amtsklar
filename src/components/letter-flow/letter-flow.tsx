"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LetterInput } from "@/components/letter-input/letter-input";
import { LetterPreview } from "@/components/letter-preview/letter-preview";
import { de } from "@/i18n/de";
import { exceedsLetterLimit } from "@/lib/letter-text";
import {
  applyChoices,
  type Choices,
  findPhrase,
  findSensitive,
  redact,
} from "@/lib/redaction";

const strings = de.letterFlow;

type Step = "input" | "preview" | "confirmed";

/**
 * Input, preview and confirmation of one letter. Everything stays in page memory: there
 * is no storage yet, and a reload starts over.
 */
export function LetterFlow() {
  const [text, setText] = useState("");
  const [step, setStep] = useState<Step>("input");
  const [hidden, setHidden] = useState<Choices["hidden"]>([]);
  const [revealed, setRevealed] = useState<Choices["revealed"]>([]);
  const confirmedHeadingRef = useRef<HTMLHeadingElement>(null);

  // The rules run once the user leaves the input, not on every keystroke.
  const found = useMemo(
    () => (step === "input" ? [] : findSensitive(text)),
    [step, text],
  );
  const matches = useMemo(
    () => applyChoices(text, found, { hidden, revealed }),
    [text, found, hidden, revealed],
  );
  const redaction = useMemo(() => redact(text, matches), [text, matches]);

  useEffect(() => {
    if (step === "confirmed") confirmedHeadingRef.current?.focus();
  }, [step]);

  if (step === "preview") {
    return (
      <LetterPreview
        text={text}
        matches={matches}
        redaction={redaction}
        onHide={(phrase) => {
          setHidden((current) =>
            current.some(
              (other) => other.toLowerCase() === phrase.toLowerCase(),
            )
              ? current
              : [...current, phrase],
          );
        }}
        onUnhide={(value) => {
          setHidden((current) =>
            current.filter((phrase) => !coversWhole(value, phrase)),
          );
        }}
        onReveal={(kind, value) => {
          setRevealed((current) => [...current, { kind, value }]);
        }}
        onBack={() => {
          setStep("input");
        }}
        onConfirm={() => {
          setStep("confirmed");
        }}
      />
    );
  }

  if (step === "confirmed") {
    return (
      <section className="flex w-full flex-col gap-4">
        <h2
          ref={confirmedHeadingRef}
          tabIndex={-1}
          className="text-2xl font-semibold outline-none"
        >
          {strings.confirmedHeading}
        </h2>
        <p className="text-sm text-neutral-600">{strings.confirmedHint}</p>
        <pre className="rounded-md border border-neutral-500 p-3 font-sans text-base break-words whitespace-pre-wrap">
          {redaction.text}
        </pre>
        <button
          type="button"
          onClick={() => {
            setStep("preview");
          }}
          className="self-start rounded-md border border-neutral-700 px-4 py-2"
        >
          {strings.backToPreview}
        </button>
      </section>
    );
  }

  return (
    <div className="flex w-full flex-col gap-4">
      <LetterInput value={text} onChange={setText} />
      <button
        type="button"
        disabled={text.trim() === "" || exceedsLetterLimit(text)}
        onClick={() => {
          setStep("preview");
        }}
        className="self-end rounded-md bg-neutral-900 px-4 py-2 text-white disabled:bg-neutral-400"
      >
        {strings.toPreview}
      </button>
    </div>
  );
}

function coversWhole(value: string, phrase: string): boolean {
  return findPhrase(value, phrase).some(
    (match) => match.start === 0 && match.end === value.length,
  );
}
