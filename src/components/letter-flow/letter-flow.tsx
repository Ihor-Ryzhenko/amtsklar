"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LetterInput } from "@/components/letter-input/letter-input";
import { LetterPreview } from "@/components/letter-preview/letter-preview";
import {
  LetterResult,
  type ResultState,
} from "@/components/letter-result/letter-result";
import { de } from "@/i18n/de";
import { requestExtraction } from "@/lib/extraction/request";
import { restoreExtraction } from "@/lib/extraction/restore";
import { exceedsLetterLimit } from "@/lib/letter-text";
import {
  applyChoices,
  type Choices,
  findPhrase,
  findSensitive,
  redact,
} from "@/lib/redaction";

const strings = de.letterFlow;

type Step = "input" | "preview" | "result";

/**
 * Input, preview and result of one letter. Everything stays in page memory: there is no
 * storage yet, and a reload starts over.
 */
export function LetterFlow() {
  const [text, setText] = useState("");
  const [step, setStep] = useState<Step>("input");
  const [hidden, setHidden] = useState<Choices["hidden"]>([]);
  const [revealed, setRevealed] = useState<Choices["revealed"]>([]);
  const [result, setResult] = useState<ResultState>({ status: "sending" });
  const requestRef = useRef<AbortController | null>(null);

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

  // A request still on its way when the page goes away is not needed any more.
  useEffect(() => () => requestRef.current?.abort(), []);

  /** Sends exactly the text the preview showed and fills the answer back in. */
  function send() {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    const { text: sent, originals } = redaction;
    setResult({ status: "sending" });
    setStep("result");
    requestExtraction(sent, controller.signal).then(
      (outcome) => {
        if (controller.signal.aborted) return;
        setResult(
          outcome.status === "ok"
            ? {
                status: "ok",
                extraction: restoreExtraction(outcome.extraction, originals),
              }
            : outcome,
        );
      },
      () => {
        // Only an aborted request rejects; the user has already moved on.
      },
    );
  }

  function backToPreview() {
    requestRef.current?.abort();
    requestRef.current = null;
    setStep("preview");
  }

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
        onConfirm={send}
      />
    );
  }

  if (step === "result") {
    return (
      <LetterResult
        letter={text}
        state={result}
        onRetry={send}
        onBack={backToPreview}
      />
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
