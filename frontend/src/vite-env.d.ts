/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare module 'virtual:pwa-register' {
  export interface RegisterSWOptions {
    immediate?: boolean
    onNeedRefresh?: () => void
    onOfflineReady?: () => void
    onRegistered?: (registration: ServiceWorkerRegistration | undefined) => void
    onRegisterError?: (error: any) => void
  }

  export function registerSW(options?: RegisterSWOptions): (reloadPage?: boolean) => Promise<void>
}

declare module 'virtual:pwa-register/react' {
  import type { RegisterSWOptions } from 'virtual:pwa-register'

  export function useRegisterSW(options?: RegisterSWOptions): {
    needRefresh: [boolean, (value: boolean) => void]
    offlineReady: [boolean, (value: boolean) => void]
    updateServiceWorker: (reloadPage?: boolean) => Promise<void>
  }
}

interface Window {
  fs?: {
    readFile: (path: string, options?: { encoding?: string }) => Promise<Uint8Array | string>
  }
  storage?: {
    get: (key: string, shared?: boolean) => Promise<{ key: string; value: string; shared: boolean } | null>
    set: (key: string, value: string, shared?: boolean) => Promise<{ key: string; value: string; shared: boolean } | null>
    delete: (key: string, shared?: boolean) => Promise<{ key: string; deleted: boolean; shared: boolean } | null>
    list: (prefix?: string, shared?: boolean) => Promise<{ keys: string[]; prefix?: string; shared: boolean } | null>
  }
}