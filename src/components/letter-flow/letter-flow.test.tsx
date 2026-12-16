import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Extraction } from "@/lib/extraction/schema";
import { LetterFlow } from "./letter-flow";

// Invented letter. Every value in PERSONAL must be gone from what is sent.
const LETTER = [
  "Jobcenter Musterstadt · Postfach 10 20 30 · 12340 Musterstadt",
  "Herrn",
  "Max Mustermann",
  "Musterstraße 12",
  "12345 Musterstadt",
  "Kundennummer: 123D456789",
  "Sehr geehrter Herr Mustermann,",
  "bitte reichen Sie die Kontoauszüge zu DE89 3704 0044 0532 0130 00 und die",
  "Geburtsurkunde von Lukas bis zum 15.12.2026 ein.",
  "Rückfragen: Telefon 030 1234567, E-Mail max.mustermann@example.de",
].join("\n");

const PERSONAL = [
  "Mustermann",
  "Musterstraße 12",
  "12345 Musterstadt",
  "123D456789",
  "DE89 3704 0044 0532 0130 00",
  "max.mustermann@example.de",
];

function enterLetter(text: string) {
  fireEvent.change(screen.getByRole("textbox", { name: "Text des Briefs" }), {
    target: { value: text },
  });
}

function click(name: string | RegExp) {
  fireEvent.click(screen.getByRole("button", { name }));
}

// Recorded the way the model answers: with the placeholders of the text it was sent.
const EXTRACTION: Extraction = {
  official: true,
  sender: {
    value: "Jobcenter Musterstadt",
    quote: "Jobcenter Musterstadt · Postfach 10 20 30",
  },
  letterType: "jobcenter",
  action: {
    value:
      "Kontoauszüge zu [IBAN_1] und die Geburtsurkunde von [HIDDEN_1] einreichen.",
    quote: "bitte reichen Sie die Kontoauszüge zu [IBAN_1] und die",
  },
  amount: null,
  consequences: null,
  letterDate: null,
  events: [
    {
      kind: "Frist",
      what: "Unterlagen einreichen",
      quote: "bis zum 15.12.2026",
      date: "2026-12-15",
      time: null,
    },
  ],
};

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation(() =>
    Promise.resolve(Response.json({ status: "ok", extraction: EXTRACTION })),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

/** The letter text of the last request to the server. */
function sentText(): string {
  const init = fetchMock.mock.lastCall?.[1];
  if (typeof init?.body !== "string") throw new Error("nothing was sent");
  return (JSON.parse(init.body) as { text: string }).text;
}

/** A request that stays open until the test aborts it. */
function waitForever(): Promise<Response> {
  return new Promise((_resolve, reject) => {
    const signal = fetchMock.mock.lastCall?.[1]?.signal;
    signal?.addEventListener("abort", () => {
      reject(new DOMException("Aborted", "AbortError"));
    });
  });
}

function status(): string {
  return screen.getByRole("status").textContent;
}

describe("LetterFlow", () => {
  test("goes to the preview only with a letter of allowed length", () => {
    render(<LetterFlow />);
    const next = screen.getByRole("button", { name: "Weiter zur Vorschau" });
    expect(next).toHaveProperty("disabled", true);

    enterLetter("   ");
    expect(next).toHaveProperty("disabled", true);

    enterLetter("a".repeat(20_001));
    expect(next).toHaveProperty("disabled", true);

    enterLetter(LETTER);
    expect(next).toHaveProperty("disabled", false);
  });

  test("sends no personal value, no hidden word and the revealed value", () => {
    render(<LetterFlow />);
    enterLetter(LETTER);
    click("Weiter zur Vorschau");

    fireEvent.click(screen.getByText("Lukas", { selector: "[data-word]" }));
    click(/^030 1234567, geschwärzt/);
    click("Aufheben");
    click("Bestätigen und senden");

    const sent = sentText();
    for (const value of [...PERSONAL, "Lukas"]) {
      expect(sent).not.toContain(value);
    }
    expect(sent).toContain("Telefon 030 1234567");
    expect(sent).toContain("Geburtsurkunde von [HIDDEN_1] bis zum 15.12.2026");
    expect(sent).toContain("Jobcenter Musterstadt ·");
  });

  test("keeps a value redacted when the user cancels the reveal", () => {
    render(<LetterFlow />);
    enterLetter(LETTER);
    click("Weiter zur Vorschau");

    click(/^030 1234567, geschwärzt/);
    click("Abbrechen");
    click("Bestätigen und senden");

    expect(sentText()).not.toContain("030 1234567");
  });

  test("keeps the user's choices after going back and editing the letter", () => {
    render(<LetterFlow />);
    enterLetter(LETTER);
    click("Weiter zur Vorschau");
    fireEvent.click(screen.getByText("Lukas", { selector: "[data-word]" }));
    click(/^030 1234567, geschwärzt/);
    click("Aufheben");

    click("Zurück");
    enterLetter(`${LETTER}\nLukas ist 7 Jahre alt.`);
    click("Weiter zur Vorschau");
    click("Bestätigen und senden");

    const sent = sentText();
    expect(sent).not.toContain("Lukas");
    expect(sent).toContain("[HIDDEN_1] ist 7 Jahre alt.");
    expect(sent).toContain("Telefon 030 1234567");
  });

  test("lets the user undo hiding a word", () => {
    render(<LetterFlow />);
    enterLetter(LETTER);
    click("Weiter zur Vorschau");

    fireEvent.click(screen.getByText("Lukas", { selector: "[data-word]" }));
    click(/^Lukas, geschwärzt/);
    click("Bestätigen und senden");

    expect(sentText()).toContain("Geburtsurkunde von Lukas");
  });

  test("shows the fields with the hidden values filled back in", async () => {
    render(<LetterFlow />);
    enterLetter(LETTER);
    click("Weiter zur Vorschau");
    fireEvent.click(screen.getByText("Lukas", { selector: "[data-word]" }));
    click("Bestätigen und senden");

    expect(sentText()).toContain("Kontoauszüge zu [IBAN_1] und die");
    expect(
      await screen.findByText(
        "Kontoauszüge zu DE89 3704 0044 0532 0130 00 und die Geburtsurkunde von Lukas einreichen.",
      ),
    ).toBeDefined();
    expect(status()).toBe("Die Auswertung ist fertig.");
    // Quotes come back with the real values and are found in the letter as entered.
    expect(screen.queryByText(/nicht geprüft/)).toBe(null);
    expect(
      screen.getAllByRole("link", { name: "Stelle im Brief" }),
    ).toHaveLength(3);
    expect(
      screen.getByText("Frist: Unterlagen einreichen – bis 15.12.2026"),
    ).toBeDefined();
  });

  test("says the letter is being read while the answer is on its way", () => {
    fetchMock.mockImplementation(waitForever);
    render(<LetterFlow />);
    enterLetter(LETTER);
    click("Weiter zur Vorschau");
    click("Bestätigen und senden");

    expect(screen.getByRole("heading", { name: "Auswertung" })).toBe(
      document.activeElement,
    );
    expect(status()).toMatch(/wird ausgewertet/);
  });

  test("cancels the request when the user goes back while waiting", () => {
    fetchMock.mockImplementation(waitForever);
    render(<LetterFlow />);
    enterLetter(LETTER);
    click("Weiter zur Vorschau");
    click("Bestätigen und senden");

    click("Zurück zur Vorschau");

    expect(fetchMock.mock.lastCall?.[1]?.signal?.aborted).toBe(true);
    expect(screen.getByRole("heading", { name: "Vorschau" })).toBeDefined();
  });

  test("ignores a late answer to a request the user left", async () => {
    let answerLeft: (response: Response) => void = () => undefined;
    fetchMock
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            answerLeft = resolve;
          }),
      )
      .mockImplementationOnce(waitForever);
    render(<LetterFlow />);
    enterLetter(LETTER);
    click("Weiter zur Vorschau");
    click("Bestätigen und senden");
    click("Zurück zur Vorschau");
    click("Bestätigen und senden");

    answerLeft(Response.json({ status: "not_official" }));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(status()).toMatch(/wird ausgewertet/);
  });

  test.each([
    [{ status: "error", error: "timeout" }, /zu lange gedauert/],
    [{ status: "error", error: "model_failed" }, /fehlgeschlagen/],
    [{ status: "error", error: "not_configured" }, /nicht verfügbar/],
  ])("shows %j and sends the same text again", async (body, text) => {
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(Response.json(body, { status: 502 })),
    );
    render(<LetterFlow />);
    enterLetter(LETTER);
    click("Weiter zur Vorschau");
    click("Bestätigen und senden");
    const first = sentText();

    expect(await screen.findByText(text)).toBeDefined();
    click("Erneut versuchen");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sentText()).toBe(first);
    expect(await screen.findByText("Die Auswertung ist fertig.")).toBeDefined();
  });

  test("tells the user when the server cannot be reached", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    render(<LetterFlow />);
    enterLetter(LETTER);
    click("Weiter zur Vorschau");
    click("Bestätigen und senden");

    expect(await screen.findByText(/nicht erreichbar/)).toBeDefined();
  });

  test("says when the text is not an official letter, without retrying", async () => {
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve(Response.json({ status: "not_official" })),
    );
    render(<LetterFlow />);
    enterLetter(LETTER);
    click("Weiter zur Vorschau");
    click("Bestätigen und senden");

    expect(await screen.findByText(/nicht wie ein Brief/)).toBeDefined();
    expect(screen.queryByRole("button", { name: "Erneut versuchen" })).toBe(
      null,
    );
    expect(screen.queryByText("Absender")).toBe(null);
  });

  test("returns from the result to the preview", async () => {
    render(<LetterFlow />);
    enterLetter(LETTER);
    click("Weiter zur Vorschau");
    click("Bestätigen und senden");
    await screen.findByText("Die Auswertung ist fertig.");

    click("Zurück zur Vorschau");

    expect(screen.getByRole("heading", { name: "Vorschau" })).toBeDefined();
  });
});
