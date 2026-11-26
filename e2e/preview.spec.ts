import { expect, test } from "@playwright/test";

// Invented letter.
const LETTER = [
  "Jobcenter Musterstadt · Postfach 10 20 30 · 12340 Musterstadt",
  "Herrn",
  "Max Mustermann",
  "Musterstraße 12",
  "12345 Musterstadt",
  "Sehr geehrter Herr Mustermann,",
  "bitte reichen Sie die Kontoauszüge zu DE89 3704 0044 0532 0130 00 und die",
  "Geburtsurkunde von Lukas bis zum 15.12.2026 ein.",
  "Rückfragen: Telefon 030 1234567",
].join("\n");

test("a letter goes from input through the preview to confirmation", async ({
  page,
}) => {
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

  await expect(page.getByRole("heading", { name: "Bestätigt" })).toBeFocused();
  const sent = (await page.locator("pre").textContent()) ?? "";
  for (const value of [
    "Mustermann",
    "Musterstraße 12",
    "12345 Musterstadt",
    "DE89 3704 0044 0532 0130 00",
    "Lukas",
  ]) {
    expect(sent).not.toContain(value);
  }
  expect(sent).toContain("Telefon 030 1234567");
  expect(sent).toContain("bis zum 15.12.2026");
});
