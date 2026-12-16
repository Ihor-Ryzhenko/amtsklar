/**
 * Checks the model's quotes against the letter. A quote counts only if it stands in the
 * letter word for word; runs of spaces, tabs and line breaks count as the same, because
 * the model often turns a line break into a space. Everything else must match exactly,
 * including case and quotation marks, so a paraphrase is never taken for a quote.
 */

export interface QuoteSpan {
  readonly start: number;
  readonly end: number;
}

/** Where the quote first stands in the letter, or null if it does not. */
export function findQuote(letter: string, quote: string): QuoteSpan | null {
  const words = quote.trim().split(/\s+/u).filter(Boolean);
  if (words.length === 0) return null;
  const pattern = new RegExp(words.map(escape).join(String.raw`\s+`), "u");
  const match = pattern.exec(letter);
  return match
    ? { start: match.index, end: match.index + match[0].length }
    : null;
}

/**
 * Whether the quote names this amount in German notation: "1.312,40", "1312,40",
 * "48,5" or "50". The amount on the card comes from the model's number, so it counts
 * only if the quoted passage says the same.
 */
export function quoteNamesAmount(quote: string, euros: number): boolean {
  const cents = Math.round(euros * 100);
  for (const [number] of quote.matchAll(GERMAN_NUMBER)) {
    const value = Number(number.replaceAll(".", "").replace(",", "."));
    if (Math.round(value * 100) === cents) return true;
  }
  return false;
}

const GERMAN_NUMBER =
  /(?<![\d.,])(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{1,2})?(?![\d])/gu;

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
}
