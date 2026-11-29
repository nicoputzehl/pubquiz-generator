// Alle UI-Texte zentral (SPEC §1). Für Mehrsprachigkeit später: weitere Datei mit gleicher Struktur.
export const de = {
  app: {
    title: 'Pubquiz Generator',
  },
  nav: {
    label: 'Hauptnavigation',
    home: 'Quiz',
    settings: 'Einstellungen',
  },
  home: {
    empty: 'Noch keine Quiz vorhanden.',
  },
  update: {
    available: 'Neue Version verfügbar.',
    reload: 'Neu laden',
    later: 'Später',
  },
  storage: {
    loading: 'Speicher wird geöffnet …',
    errorTitle: 'Speicher nicht verfügbar',
    details: 'Technische Details',
    errors: {
      locked:
        'Die App ist bereits in einem anderen Fenster oder Tab geöffnet. Bitte dort weiterarbeiten oder das andere Fenster schließen und neu laden.',
      unsupported:
        'Dieser Browser unterstützt die lokale Speicherung nicht (z. B. im privaten Fenster). Bitte Chrome, Edge, Brave oder Safari im normalen Modus verwenden.',
      'newer-schema':
        'Die gespeicherten Daten wurden mit einer neueren Version der App erstellt. Bitte die App neu laden, um die aktuelle Version zu erhalten.',
      unknown: 'Beim Öffnen des Speichers ist ein unerwarteter Fehler aufgetreten.',
    },
  },
  settings: {
    title: 'Einstellungen',
    storageTitle: 'Speicher',
    persisted: 'Daten werden dauerhaft gespeichert.',
    notPersisted: 'Der Browser darf die Daten bei Speichermangel löschen.',
    persistUnknown: 'Der Browser meldet nicht, ob Daten dauerhaft gespeichert werden.',
    requestPersist: 'Dauerhaftes Speichern anfordern',
    usage: (used: string, quota: string) => `${used} von ${quota} belegt`,
    media: (count: number, size: string) => `${count} ${count === 1 ? 'Mediendatei' : 'Mediendateien'} (${size})`,
    database: (sqlite: string, schema: number) => `SQLite ${sqlite} · Schema-Version ${schema}`,
  },
} as const;

export const t = de;
