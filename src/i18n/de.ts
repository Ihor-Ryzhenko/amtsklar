import type { SensitiveKind } from "@/lib/redaction";

// Interface strings. German is the default and, for now, the only interface language.
export const de = {
  letterInput: {
    label: "Text des Briefs",
    hint: "Fügen Sie den Text des Briefs ein. Bevor etwas gesendet wird, sehen Sie genau, was übertragen wird.",
    counter: (length: string, max: string) => `${length} von ${max} Zeichen`,
    tooLong: (max: string) =>
      `Der Text ist länger als ${max} Zeichen. Bitte kürzen Sie ihn.`,
  },
  letterFlow: {
    toPreview: "Weiter zur Vorschau",
    confirmedHeading: "Bestätigt",
    confirmedHint:
      "Die Auswertung ist noch nicht verfügbar. Gesendet wird dann genau dieser Text:",
    backToPreview: "Zurück zur Vorschau",
  },
  letterPreview: {
    heading: "Vorschau",
    hint: "Markierte Stellen werden nicht gesendet. Tippen Sie auf ein Wort, um es zu schwärzen, oder auf eine markierte Stelle, um die Schwärzung aufzuheben.",
    summary: "Geschwärzt:",
    nothingFound:
      "Es wurden keine persönlichen Daten erkannt. Prüfen Sie den Text und schwärzen Sie Namen selbst.",
    showSent: "So wird gesendet",
    redacted: (value: string, placeholder: string) =>
      `${value}, geschwärzt als ${placeholder}. Schwärzung aufheben`,
    hideLabel: "Weiteres Wort schwärzen",
    hideHint: "Jede Stelle, an der das Wort im Brief steht, wird geschwärzt.",
    hideButton: "Schwärzen",
    notInLetter: (phrase: string) => `„${phrase}“ kommt im Brief nicht vor.`,
    revealHeading: "Schwärzung aufheben?",
    revealText: (value: string, count: number) =>
      count === 1
        ? `„${value}“ wird dann an das Sprachmodell gesendet.`
        : `„${value}“ wird dann an allen ${String(count)} Stellen an das Sprachmodell gesendet.`,
    revealConfirm: "Aufheben",
    revealCancel: "Abbrechen",
    back: "Zurück",
    confirm: "Bestätigen und senden",
  },
  kinds: {
    iban: "IBAN",
    email: "E-Mail",
    phone: "Telefon",
    birthDate: "Geburtsdatum",
    caseNo: "Aktenzeichen",
    customerNo: "Kundennummer",
    bgNo: "BG-Nummer",
    insuranceNo: "Versicherungsnummer",
    taxId: "Steuernummer",
    name: "Name",
    address: "Adresse",
    hidden: "von Ihnen geschwärzt",
  } satisfies Record<SensitiveKind, string>,
} as const;
