import type { Extraction } from "@/lib/extraction/schema";
import { restore } from "@/lib/redaction";

/**
 * Puts the redacted values back into the model's answer. This runs in the browser: the
 * originals never reach the server. Dates, kinds and amounts carry no placeholders.
 */
export function restoreExtraction(
  extraction: Extraction,
  originals: ReadonlyMap<string, string>,
): Extraction {
  const text = (value: string) => restore(value, originals);
  const quoted = <T extends { quote: string }>(field: T | null): T | null =>
    field && { ...field, quote: text(field.quote) };
  const phrase = (field: { value: string; quote: string } | null) =>
    field && { value: text(field.value), quote: text(field.quote) };

  return {
    ...extraction,
    sender: phrase(extraction.sender),
    action: phrase(extraction.action),
    consequences: phrase(extraction.consequences),
    amount: quoted(extraction.amount),
    letterDate: quoted(extraction.letterDate),
    events: extraction.events.map((event) => ({
      ...event,
      what: text(event.what),
      quote: text(event.quote),
    })),
  };
}
