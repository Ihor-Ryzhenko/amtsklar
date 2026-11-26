"use client";

import {
  type MouseEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { de } from "@/i18n/de";
import {
  findPhrase,
  type Redaction,
  type SensitiveKind,
  type SensitiveMatch,
} from "@/lib/redaction";

const strings = de.letterPreview;
const WORD = /[\p{L}\p{N}]+(?:[-'’][\p{L}\p{N}]+)*/gu;

interface PendingReveal {
  readonly kind: SensitiveKind;
  readonly value: string;
  readonly count: number;
}

interface LetterPreviewProps {
  readonly text: string;
  /** Matches after the user's choices, in text order. */
  readonly matches: readonly SensitiveMatch[];
  readonly redaction: Redaction;
  readonly onHide: (phrase: string) => void;
  /** Undoes the user's own hiding of the phrase this value came from. */
  readonly onUnhide: (value: string) => void;
  readonly onReveal: (kind: SensitiveKind, value: string) => void;
  readonly onBack: () => void;
  readonly onConfirm: () => void;
}

export function LetterPreview({
  text,
  matches,
  redaction,
  onHide,
  onUnhide,
  onReveal,
  onBack,
  onConfirm,
}: LetterPreviewProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [showSent, setShowSent] = useState(false);
  const [phrase, setPhrase] = useState("");
  const [notFound, setNotFound] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingReveal | null>(null);
  const id = useId();
  const phraseId = `${id}-phrase`;
  const phraseHintId = `${id}-phrase-hint`;
  const revealHeadingId = `${id}-reveal-heading`;

  // The preview replaces the input, so focus moves to its heading for screen readers.
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  useEffect(() => {
    if (pending) dialogRef.current?.showModal();
  }, [pending]);

  function hide(value: string): boolean {
    const trimmed = value.trim();
    if (trimmed === "") return false;
    if (findPhrase(text, trimmed).length === 0) {
      setNotFound(trimmed);
      return false;
    }
    setNotFound(null);
    onHide(trimmed);
    return true;
  }

  function handleMatch(match: SensitiveMatch) {
    const value = text.slice(match.start, match.end);
    if (match.kind === "hidden") {
      onUnhide(value);
      return;
    }
    const count = matches.filter(
      (other) =>
        other.kind === match.kind &&
        text.slice(other.start, other.end) === value,
    ).length;
    setPending({ kind: match.kind, value, count });
  }

  function handleWordClick(event: MouseEvent<HTMLDivElement>) {
    const target = event.target;
    if (target instanceof HTMLElement && target.dataset.word) {
      hide(target.dataset.word);
    }
  }

  const nodes: ReactNode[] = [];
  let cursor = 0;
  matches.forEach((match, index) => {
    nodes.push(...words(text.slice(cursor, match.start), cursor));
    const value = text.slice(match.start, match.end);
    const placeholder = redaction.placeholders[index];
    nodes.push(
      <button
        key={`match-${String(match.start)}`}
        type="button"
        onClick={() => {
          handleMatch(match);
        }}
        aria-label={strings.redacted(value, placeholder)}
        className="rounded bg-amber-200 px-1 text-left text-neutral-900 underline decoration-amber-700 decoration-2"
      >
        {value}{" "}
        <span aria-hidden="true" className="text-xs text-amber-900">
          {placeholder.slice(1, -1)}
        </span>
      </button>,
    );
    cursor = match.end;
  });
  nodes.push(...words(text.slice(cursor), cursor));

  return (
    <section className="flex w-full flex-col gap-4">
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="text-2xl font-semibold outline-none"
      >
        {strings.heading}
      </h2>
      <p className="text-sm text-neutral-600">{strings.hint}</p>
      <p className="text-sm">{summarize(matches, redaction.placeholders)}</p>

      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={showSent}
          onChange={(event) => {
            setShowSent(event.target.checked);
          }}
          className="size-5"
        />
        {strings.showSent}
      </label>

      {showSent ? (
        <pre className="rounded-md border border-neutral-500 p-3 font-sans text-base break-words whitespace-pre-wrap">
          {redaction.text}
        </pre>
      ) : (
        // Words are plain spans with one click handler here instead of thousands of
        // buttons: screen readers keep reading the letter as text, and it wraps and
        // copies like text. Keyboard users hide words with the field below.
        // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- see the comment above
        <div
          onClick={handleWordClick}
          className="rounded-md border border-neutral-500 p-3 text-base break-words whitespace-pre-wrap [&_[data-word]]:cursor-pointer [&_[data-word]:hover]:bg-neutral-200"
        >
          {nodes}
        </div>
      )}

      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (hide(phrase)) setPhrase("");
        }}
        className="flex flex-col gap-2"
      >
        <label htmlFor={phraseId} className="font-medium">
          {strings.hideLabel}
        </label>
        <p id={phraseHintId} className="text-sm text-neutral-600">
          {strings.hideHint}
        </p>
        <div className="flex gap-2">
          <input
            id={phraseId}
            type="text"
            value={phrase}
            onChange={(event) => {
              setPhrase(event.target.value);
            }}
            aria-describedby={phraseHintId}
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 rounded-md border border-neutral-500 p-2 text-base"
          />
          <button
            type="submit"
            className="rounded-md border border-neutral-700 px-4 py-2"
          >
            {strings.hideButton}
          </button>
        </div>
        <p aria-live="polite" className="text-sm text-red-700">
          {notFound === null ? null : strings.notInLetter(notFound)}
        </p>
      </form>

      <div className="flex flex-wrap justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="rounded-md border border-neutral-700 px-4 py-2"
        >
          {strings.back}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="rounded-md bg-neutral-900 px-4 py-2 text-white"
        >
          {strings.confirm}
        </button>
      </div>

      <dialog
        ref={dialogRef}
        aria-labelledby={revealHeadingId}
        onClose={() => {
          setPending(null);
        }}
        className="m-auto max-w-sm rounded-md p-4 backdrop:bg-black/50"
      >
        {pending ? (
          <div className="flex flex-col gap-4">
            <h3 id={revealHeadingId} className="text-lg font-semibold">
              {strings.revealHeading}
            </h3>
            <p>{strings.revealText(pending.value, pending.count)}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  dialogRef.current?.close();
                }}
                className="rounded-md border border-neutral-700 px-4 py-2"
              >
                {strings.revealCancel}
              </button>
              <button
                type="button"
                onClick={() => {
                  onReveal(pending.kind, pending.value);
                  dialogRef.current?.close();
                }}
                className="rounded-md bg-neutral-900 px-4 py-2 text-white"
              >
                {strings.revealConfirm}
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </section>
  );
}

/** Plain text with each word in a span that the click handler can read. */
function words(segment: string, offset: number): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  for (const match of segment.matchAll(WORD)) {
    if (match.index > cursor) nodes.push(segment.slice(cursor, match.index));
    nodes.push(
      <span key={`word-${String(offset + match.index)}`} data-word={match[0]}>
        {match[0]}
      </span>,
    );
    cursor = match.index + match[0].length;
  }
  if (cursor < segment.length) nodes.push(segment.slice(cursor));
  return nodes;
}

function summarize(
  matches: readonly SensitiveMatch[],
  placeholders: readonly string[],
): string {
  if (matches.length === 0) return strings.nothingFound;
  const byKind = new Map<SensitiveKind, Set<string>>();
  matches.forEach((match, index) => {
    const set = byKind.get(match.kind) ?? new Set<string>();
    set.add(placeholders[index]);
    byKind.set(match.kind, set);
  });
  const parts = Array.from(
    byKind,
    ([kind, values]) => `${de.kinds[kind]} (${String(values.size)})`,
  );
  return `${strings.summary} ${parts.join(", ")}`;
}
