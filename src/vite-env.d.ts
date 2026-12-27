/// <reference types="vite/client" />

declare const __APP_BUILD_ID__: string
declare const __PUBLIC_ASSET_HASHES__: Record<string, string>

interface ImportMetaEnv {
  readonly VITE_PORT?: string
  readonly VITE_PREVIEW_PORT?: string
  readonly VITE_SERVER_PORT?: string
  readonly VITE_WS_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
