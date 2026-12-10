import * as z from "zod";

/**
 * Fields the model extracts from one letter (SPEC §4.2). The same schema is sent to the
 * model as a JSON Schema and checks its answer: strict mode is a hint on some providers.
 *
 * Every field carries an exact quote from the letter, so the result screen can find and
 * highlight it (§4.4). Fields the letter does not have are `null`, not missing: strict
 * mode needs every property listed as required.
 */

/** Letter kinds from SPEC §2. */
export const LETTER_TYPES = [
  "jobcenter",
  "immigration_office",
  "tax_office",
  "health_insurance",
  "broadcasting_fee",
  "city_services",
  "other_official",
] as const;

export const EVENT_KINDS = ["Frist", "Termin"] as const;

const quote = z
  .string()
  .describe(
    "Exact text copied from the letter, character for character, including placeholders such as [NAME_1].",
  );

const quoted = (description: string) =>
  z
    .object({ value: z.string().describe(description), quote })
    .nullable()
    .describe("null if the letter does not say it.");

const isoDate = z.iso.date().describe("Calendar date as YYYY-MM-DD.");

export const extractionSchema = z.object({
  official: z
    .boolean()
    .describe(
      "false if the text is not a letter from a German authority, health insurer or public broadcaster. Then every other field is null and events is empty.",
    ),
  sender: quoted("Name of the authority that sent the letter."),
  letterType: z.enum(LETTER_TYPES).nullable(),
  action: quoted(
    "What the recipient has to do, in one short plain German sentence.",
  ),
  amount: z
    .object({
      euros: z.number().describe("Amount in euros, e.g. 312.4."),
      quote,
    })
    .nullable()
    .describe(
      "The main amount the letter is about (to pay, to receive, owed); null if none.",
    ),
  consequences: quoted(
    "What happens if the recipient misses the deadline, in one short plain German sentence, only if the letter says so.",
  ),
  letterDate: z.object({ value: isoDate, quote }).nullable(),
  events: z
    .array(
      z.object({
        kind: z
          .enum(EVENT_KINDS)
          .describe(
            "Frist: something must be done by a date or within a period. Termin: the recipient must appear on a given day and time.",
          ),
        what: z
          .string()
          .describe(
            "What is due, in a few plain German words, e.g. 'Kontoauszüge einreichen'.",
          ),
        quote: quote.describe(
          "Exact text from the letter that states the deadline or appointment, e.g. 'innerhalb von 14 Tagen nach Erhalt dieses Schreibens'.",
        ),
        date: isoDate
          .nullable()
          .describe(
            "The date only if the letter names it explicitly; null for periods such as 'innerhalb von 14 Tagen'. Never compute it.",
          ),
        time: z
          .string()
          .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)
          .nullable()
          .describe("Time of a Termin as HH:MM, if the letter names it."),
      }),
    )
    .describe("Every deadline and appointment in the letter; empty if none."),
});

export type Extraction = z.infer<typeof extractionSchema>;

/** What `POST /api/extract` answers. */
export type ExtractResponse =
  | { status: "ok"; extraction: Extraction }
  | { status: "not_official" }
  | {
      status: "error";
      error:
        | "bad_request"
        | "too_long"
        | "not_configured"
        | "model_failed"
        | "timeout";
    };

/**
 * The schema as JSON Schema for the model. Claude's strict mode rejects `pattern`, which
 * zod adds for dates and regexes, so it is left out here; zod still checks the answer.
 */
export function extractionJsonSchema(): Record<string, unknown> {
  const schema = z.toJSONSchema(extractionSchema, {
    override: (context) => {
      delete context.jsonSchema.pattern;
    },
  });
  delete schema.$schema;
  return schema;
}
