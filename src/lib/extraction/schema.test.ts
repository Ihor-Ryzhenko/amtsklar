import { describe, expect, it } from "vitest";
import {
  type Extraction,
  extractionJsonSchema,
  extractionSchema,
} from "@/lib/extraction/schema";

// Keywords Claude's strict mode does not accept.
const UNSUPPORTED = [
  "pattern",
  "minLength",
  "maxLength",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "minItems",
  "maxItems",
  "uniqueItems",
  "$schema",
];

function* nodes(value: unknown): Generator<Record<string, unknown>> {
  if (Array.isArray(value)) {
    for (const item of value) yield* nodes(item);
  } else if (typeof value === "object" && value !== null) {
    const node = value as Record<string, unknown>;
    yield node;
    for (const child of Object.values(node)) yield* nodes(child);
  }
}

const answer: Extraction = {
  official: true,
  sender: { value: "Musterkasse", quote: "Musterkasse · Geschäftsstelle Nord" },
  letterType: "health_insurance",
  action: {
    value: "Den Fragebogen ausgefüllt zurückschicken.",
    quote: "senden Sie uns den beiliegenden Fragebogen ausgefüllt zurück",
  },
  amount: null,
  consequences: null,
  letterDate: { value: "2027-02-03", quote: "03.02.2027" },
  events: [
    {
      kind: "Frist",
      what: "Fragebogen zurückschicken",
      quote: "innerhalb von drei Wochen",
      date: null,
      time: null,
    },
  ],
};

describe("extraction JSON Schema", () => {
  const schema = extractionJsonSchema();

  it("uses only keywords that strict mode accepts", () => {
    for (const node of nodes(schema)) {
      for (const keyword of UNSUPPORTED) {
        expect(node).not.toHaveProperty(keyword);
      }
    }
  });

  it("closes every object and lists all its properties as required", () => {
    let objects = 0;
    for (const node of nodes(schema)) {
      if (node.type !== "object") continue;
      objects += 1;
      expect(node.additionalProperties).toBe(false);
      expect(node.required).toEqual(
        Object.keys(node.properties as Record<string, unknown>),
      );
    }
    expect(objects).toBeGreaterThan(5);
  });
});

describe("extraction schema", () => {
  it("accepts a complete answer", () => {
    expect(extractionSchema.safeParse(answer).success).toBe(true);
  });

  it("rejects a date that is not YYYY-MM-DD", () => {
    const wrong = {
      ...answer,
      letterDate: { value: "03.02.2027", quote: "03.02.2027" },
    };
    expect(extractionSchema.safeParse(wrong).success).toBe(false);
  });

  it("rejects an appointment time that is not HH:MM", () => {
    const wrong = {
      ...answer,
      events: [
        { ...answer.events[0], kind: "Termin", date: "2027-02-20", time: "9" },
      ],
    };
    expect(extractionSchema.safeParse(wrong).success).toBe(false);
  });

  it("rejects an unknown event kind and a missing field", () => {
    const kind = {
      ...answer,
      events: [{ ...answer.events[0], kind: "Mahnung" }],
    };
    const missing: Record<string, unknown> = { ...answer };
    delete missing.consequences;
    expect(extractionSchema.safeParse(kind).success).toBe(false);
    expect(extractionSchema.safeParse(missing).success).toBe(false);
  });
});
