import "server-only";

/**
 * The only place that talks to the model (SPEC §8). Requests go through OpenRouter and
 * may only reach endpoints that keep no data (§5): `data_collection: "deny"` and
 * `zdr: true`. `require_parameters: true` keeps them off endpoints without structured
 * output, where the schema would be silently ignored.
 */

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
export const MODEL = "anthropic/claude-haiku-5.5";
const TIMEOUT_MS = 60_000;
// Room for adaptive thinking plus the answer; an answer is about 600 tokens.
const MAX_TOKENS = 8_000;

export interface ModelRequest {
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
}

export interface ModelUsage {
  promptTokens: number;
  completionTokens: number;
}

export interface ModelResult {
  /** The answer parsed from JSON; the caller checks it against its schema. */
  content: unknown;
  usage: ModelUsage | null;
}

/** Why a call failed. Carries no letter text, so it is safe to log. */
export class ModelError extends Error {
  constructor(
    readonly reason:
      | "not_configured"
      | "timeout"
      | "network"
      | "http"
      | "truncated"
      | "malformed",
    readonly status?: number,
  ) {
    super(status === undefined ? reason : `${reason} ${String(status)}`);
    this.name = "ModelError";
  }
}

export async function callModel(request: ModelRequest): Promise<ModelResult> {
  const key = process.env.OPENROUTER_API_KEY;
  if (key === undefined || key === "") throw new ModelError("not_configured");

  let response: Response;
  try {
    response = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: request.system },
          { role: "user", content: request.user },
        ],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: request.schemaName,
            strict: true,
            schema: request.schema,
          },
        },
        max_tokens: MAX_TOKENS,
        provider: {
          data_collection: "deny",
          zdr: true,
          require_parameters: true,
        },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    throw new ModelError(
      error instanceof DOMException && error.name === "TimeoutError"
        ? "timeout"
        : "network",
    );
  }

  if (!response.ok) throw new ModelError("http", response.status);

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new ModelError("malformed");
  }
  return parseCompletion(body);
}

interface Completion {
  choices?: { finish_reason?: string; message?: { content?: unknown } }[];
  usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
}

function parseCompletion(body: unknown): ModelResult {
  const completion = (body ?? {}) as Completion;
  const choice = completion.choices?.[0];
  if (choice?.finish_reason === "length") throw new ModelError("truncated");
  const text = choice?.message?.content;
  if (typeof text !== "string") throw new ModelError("malformed");

  let content: unknown;
  try {
    content = JSON.parse(text);
  } catch {
    throw new ModelError("malformed");
  }

  const { prompt_tokens: prompt, completion_tokens: output } =
    completion.usage ?? {};
  return {
    content,
    usage:
      typeof prompt === "number" && typeof output === "number"
        ? { promptTokens: prompt, completionTokens: output }
        : null,
  };
}
