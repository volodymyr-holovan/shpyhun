/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** The web version's public address (docs/RELEASING.md); unset: none, the app shares codes only. */
  readonly VITE_PUBLIC_URL?: string;
  readonly VITE_MAFIA_ONLINE?: string;
}

/** package.json "version", injected by vite.config.ts. */
declare const __APP_VERSION__: string;
