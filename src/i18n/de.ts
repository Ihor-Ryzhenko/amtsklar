import type { Extraction } from "@/lib/extraction/schema";
import type { SensitiveKind } from "@/lib/redaction";

type LetterType = NonNullable<Extraction["letterType"]>;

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
  },
  letterResult: {
    heading: "Auswertung",
    sending: "Der Brief wird ausgewertet. Das kann bis zu einer Minute dauern.",
    done: "Die Auswertung ist fertig.",
    notOfficial:
      "Der Text sieht nicht wie ein Brief einer Behörde, einer Krankenkasse oder des Beitragsservice aus. Er wurde deshalb nicht ausgewertet.",
    errors: {
      network:
        "Der Server ist nicht erreichbar. Prüfen Sie die Internetverbindung und versuchen Sie es erneut.",
      timeout:
        "Die Auswertung hat zu lange gedauert. Bitte versuchen Sie es erneut.",
      model_failed:
        "Die Auswertung ist fehlgeschlagen. Bitte versuchen Sie es erneut.",
      bad_request:
        "Die Auswertung ist fehlgeschlagen. Bitte versuchen Sie es erneut.",
      not_configured:
        "Die Auswertung ist gerade nicht verfügbar. Bitte versuchen Sie es später erneut.",
      too_long: (max: string) =>
        `Mit den Platzhaltern ist der Text länger als ${max} Zeichen. Bitte kürzen Sie ihn.`,
    },
    retry: "Erneut versuchen",
    back: "Zurück zur Vorschau",
    fields: {
      sender: "Absender",
      letterType: "Art des Briefs",
      action: "Was Sie tun sollen",
      amount: "Betrag",
      consequences: "Wenn Sie die Frist versäumen",
      letterDate: "Datum des Briefs",
      events: "Fristen und Termine",
    },
    notStated: "Im Brief nicht genannt",
    quoteLink: "Stelle im Brief",
    notChecked: "nicht geprüft",
    quoteMissing: "Diese Stelle steht so nicht im Brief.",
    amountMissing: "Dieser Betrag steht so nicht an dieser Stelle im Brief.",
    disclaimer:
      "Amtsklar erklärt den Brief, ersetzt aber keine Rechtsberatung.",
    letterHeading: "Ihr Brief",
    letterHint:
      "Markiert sind die Stellen, auf die sich die Auswertung stützt. Der Brief bleibt auf diesem Gerät.",
    noEvents: "Keine Fristen oder Termine gefunden.",
    by: (date: string) => `bis ${date}`,
    on: (date: string) => `am ${date}`,
    time: (time: string) => `${time} Uhr`,
    estimated: (phrase: string) => `geschätzt ab Briefdatum: „${phrase}“`,
    letterTypes: {
      jobcenter: "Jobcenter oder Agentur für Arbeit",
      immigration_office: "Ausländerbehörde",
      tax_office: "Finanzamt",
      health_insurance: "Krankenkasse",
      broadcasting_fee: "Rundfunkbeitrag",
      city_services: "Stadt oder Gemeinde",
      other_official: "Sonstige Behörde",
    } satisfies Record<LetterType, string>,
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
