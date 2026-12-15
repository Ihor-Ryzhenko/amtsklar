import type { ExtractResponse, Extraction } from "@/lib/extraction/schema";

type ServerError = Extract<ExtractResponse, { status: "error" }>["error"];

/** What the browser gets back: the server's answer, or "network" if there was none. */
export type ExtractOutcome =
  | Exclude<ExtractResponse, { status: "error" }>
  | { status: "error"; error: ServerError | "network" };

const SERVER_ERRORS: ReadonlySet<string> = new Set<ServerError>([
  "bad_request",
  "too_long",
  "not_configured",
  "model_failed",
  "timeout",
]);

/**
 * Sends the confirmed, redacted text to the server. Only this text leaves the browser.
 * An aborted request rejects with the abort error, so the caller can drop it.
 */
export async function requestExtraction(
  text: string,
  signal: AbortSignal,
): Promise<ExtractOutcome> {
  let response: Response;
  try {
    response = await fetch("/api/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    return { status: "error", error: "network" };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    if (signal.aborted) throw error;
    // A platform error page instead of our JSON, e.g. when the function crashed.
    return { status: "error", error: "model_failed" };
  }
  return readOutcome(body);
}

/**
 * Checks only the shape the page branches on. The fields were already checked against
 * the schema on the server, and the schema library is kept out of the page bundle.
 */
function readOutcome(body: unknown): ExtractOutcome {
  const answer = (body ?? {}) as {
    status?: unknown;
    error?: unknown;
    extraction?: unknown;
  };
  if (
    answer.status === "ok" &&
    typeof answer.extraction === "object" &&
    answer.extraction !== null
  ) {
    return { status: "ok", extraction: answer.extraction as Extraction };
  }
  if (answer.status === "not_official") return { status: "not_official" };
  if (
    answer.status === "error" &&
    typeof answer.error === "string" &&
    SERVER_ERRORS.has(answer.error)
  ) {
    return { status: "error", error: answer.error as ServerError };
  }
  return { status: "error", error: "model_failed" };
}
