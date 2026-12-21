/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Full backend URL, for builds not served by the dev server. */
  readonly VITE_API_URL?: string;
  /** Address whose Gravatar picture is shown. */
  readonly VITE_GRAVATAR_EMAIL?: string;
}
