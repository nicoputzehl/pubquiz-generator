/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Nur im E2E-Build gesetzt: macht den Speicher als `window.__storage` für Tests zugänglich. */
  readonly VITE_E2E?: string;
}
