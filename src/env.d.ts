/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />
declare const __APP_VERSION__: string;

interface ImportMetaEnv {
  /** レートの入口の住所の頭（スマホのアプリにするときなどに変える。空なら同じ住所） */
  readonly VITE_API_BASE?: string;
}

declare module 'country-coder' {
  export function iso1A2Code(location: [number, number], options?: { level?: string }): string | null;
}
