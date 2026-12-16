import { expect, test } from "@playwright/test";

// Invented letter. None of PERSONAL may reach the server.
const LETTER = [
  "Jobcenter Musterstadt · Postfach 10 20 30 · 12340 Musterstadt",
  "Herrn",
  "Max Mustermann",
  "Musterstraße 12",
  "12345 Musterstadt",
  "Sehr geehrter Herr Mustermann,",
  "bitte reichen Sie die Kontoauszüge zu DE89 3704 0044 0532 0130 00 und die",
  "Geburtsurkunde von Lukas bis zum 15.12.2026 ein.",
  "Rückfragen: Telefon 030 1234567, E-Mail max.mustermann@example.de",
].join("\n");

const PERSONAL = [
  "Mustermann",
  "Musterstraße 12",
  "12345 Musterstadt",
  "DE89 3704 0044 0532 0130 00",
  "max.mustermann@example.de",
  "Lukas",
];

// Recorded the way the model answers: with the placeholders of the text it was sent.
const ANSWER = {
  status: "ok",
  extraction: {
    official: true,
    sender: { value: "Jobcenter Musterstadt", quote: "Jobcenter Musterstadt" },
    letterType: "jobcenter",
    action: {
      value: "Die Geburtsurkunde von [HIDDEN_1] einreichen.",
      quote: "Geburtsurkunde von [HIDDEN_1] bis zum 15.12.2026 ein",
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
  },
};

test("a letter goes from input through the preview to its fields", async ({
  page,
}) => {
  const sent: string[] = [];
  const otherHosts: string[] = [];
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.host !== "localhost:3000") otherHosts.push(url.host);
  });
  await page.route("/api/extract", async (route) => {
    sent.push(route.request().postData() ?? "");
    await route.fulfill({ json: ANSWER });
  });

  await page.goto("/");
  await page.getByRole("textbox", { name: "Text des Briefs" }).fill(LETTER);
  await page.getByRole("button", { name: "Weiter zur Vorschau" }).click();

  await expect(page.getByRole("heading", { name: "Vorschau" })).toBeFocused();
  // The preview must fit a phone screen without sideways scrolling.
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  await page.getByText("Lukas", { exact: true }).click();
  await expect(
    page.getByRole("button", { name: /^Lukas, geschwärzt als \[HIDDEN_1\]/ }),
  ).toBeVisible();

  const phone = page.getByRole("button", { name: /^030 1234567, geschwärzt/ });
  const dialog = page.getByRole("dialog", { name: "Schwärzung aufheben?" });
  await phone.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(phone).toBeVisible();

  await phone.click();
  await dialog.getByRole("button", { name: "Aufheben" }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: "Bestätigen und senden" }).click();

  await expect(page.getByRole("heading", { name: "Auswertung" })).toBeFocused();
  await expect(page.getByRole("status")).toHaveText(
    "Die Auswertung ist fertig.",
  );

  // Exactly one request left the page, and it holds none of the personal values.
  expect(sent).toHaveLength(1);
  expect(otherHosts).toEqual([]);
  const { text } = JSON.parse(sent[0]) as { text: string };
  for (const value of PERSONAL) {
    expect(text).not.toContain(value);
  }
  expect(text).toContain("Geburtsurkunde von [HIDDEN_1] bis zum 15.12.2026");
  expect(text).toContain("Telefon 030 1234567");

  // The hidden word comes back only on the page.
  await expect(
    page.getByText("Die Geburtsurkunde von Lukas einreichen."),
  ).toBeVisible();
  await expect(
    page.getByText("Frist: Unterlagen einreichen – bis 15.12.2026"),
  ).toBeVisible();

  // Every quote stands in the letter, so each field links to its marked place. The
  // deadline quote lies inside the action quote, so that passage is cut in three.
  await expect(page.getByText(/nicht geprüft/)).toHaveCount(0);
  await expect(page.locator("mark")).toHaveText([
    "Jobcenter Musterstadt",
    "Geburtsurkunde von Lukas ",
    "bis zum 15.12.2026",
    " ein",
  ]);
  await page.getByRole("link", { name: "Stelle im Brief" }).first().click();
  await expect(page).toHaveURL(/#quote-sender$/);
  await expect(
    page.getByText("keine Rechtsberatung", { exact: false }),
  ).toBeVisible();
  const overflowAfter = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflowAfter).toBeLessThanOrEqual(0);
});
