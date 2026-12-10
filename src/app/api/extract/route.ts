import * as z from "zod";
import type { ExtractResponse } from "@/lib/extraction/schema";
import { exceedsLetterLimit, MAX_LETTER_LENGTH } from "@/lib/letter-text";
import { extractFields } from "@/server/extract";
import { ModelError, type ModelUsage } from "@/server/model";

// The model call times out after 60 s; leave room for the rest of the request.
export const maxDuration = 90;

// JSON escaping can turn one character into up to six bytes (\u0000), so a letter at the
// limit fits in this. A body declared larger is refused before it is read.
const MAX_BODY_BYTES = MAX_LETTER_LENGTH * 6 + 1_024;

const requestSchema = z.object({ text: z.string() });

/**
 * Takes the redacted text of one letter and returns its fields (SPEC §4). The server
 * keeps no letter text: the log line has only time, status and token counts (§5).
 */
export async function POST(request: Request): Promise<Response> {
  const started = Date.now();
  const reply = (
    httpStatus: number,
    body: ExtractResponse,
    extra: { usage?: ModelUsage | null; reason?: string } = {},
  ) => {
    console.info(
      JSON.stringify({
        route: "/api/extract",
        status: httpStatus,
        durationMs: Date.now() - started,
        promptTokens: extra.usage?.promptTokens ?? null,
        completionTokens: extra.usage?.completionTokens ?? null,
        ...(extra.reason === undefined ? {} : { reason: extra.reason }),
      }),
    );
    return Response.json(body, { status: httpStatus });
  };

  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) {
    return reply(413, { status: "error", error: "too_long" });
  }
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return reply(413, { status: "error", error: "too_long" });
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return reply(400, { status: "error", error: "bad_request" });
  }
  const parsed = requestSchema.safeParse(json);
  if (!parsed.success || parsed.data.text.trim() === "") {
    return reply(400, { status: "error", error: "bad_request" });
  }
  const { text } = parsed.data;
  if (exceedsLetterLimit(text)) {
    return reply(413, { status: "error", error: "too_long" });
  }

  try {
    const { extraction, usage } = await extractFields(text);
    if (extraction === null) {
      return reply(
        502,
        { status: "error", error: "model_failed" },
        { usage, reason: "schema_mismatch" },
      );
    }
    if (!extraction.official) {
      return reply(200, { status: "not_official" }, { usage });
    }
    return reply(200, { status: "ok", extraction }, { usage });
  } catch (error) {
    if (!(error instanceof ModelError)) throw error;
    const reason = error.message;
    if (error.reason === "not_configured") {
      return reply(
        503,
        { status: "error", error: "not_configured" },
        { reason },
      );
    }
    if (error.reason === "timeout") {
      return reply(504, { status: "error", error: "timeout" }, { reason });
    }
    return reply(502, { status: "error", error: "model_failed" }, { reason });
  }
}
