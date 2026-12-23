import type {
  NimiModelPillIntrinsicProps,
  NimiShellIntrinsicProps,
} from '@nimiplatform/app-shell';

declare module 'react' {
  namespace JSX {
    interface IntrinsicElements {
      'nimi-shell': NimiShellIntrinsicProps;
      'nimi-model-pill': NimiModelPillIntrinsicProps;
    }
  }
}

export interface MonicaHostConnectionStatus {
  readonly connected: boolean;
  readonly serverUrl: string | null;
  readonly serverOrigin: string | null;
  readonly basePath: string;
  readonly userName: string | null;
  readonly accountName: string | null;
  readonly hasSavedToken: boolean;
  readonly credentialStorageMode: 'safe-storage' | 'session-only' | 'none';
  readonly proxyBaseUrl: string | null;
}

export interface MonicaHostBridge {
  getConnectionStatus(): Promise<MonicaHostConnectionStatus | null>;
  testConnection(payload: {
    serverUrl: string;
    apiToken: string;
  }): Promise<{
    readonly ok: boolean;
    readonly serverUrl?: string;
    readonly serverOrigin?: string;
    readonly userName?: string;
    readonly accountName?: string;
    readonly error?: string;
  }>;
  connectServer(payload: {
    serverUrl: string;
    apiToken: string;
  }): Promise<{
    readonly ok: boolean;
    readonly status?: MonicaHostConnectionStatus;
    readonly error?: string;
  }>;
  disconnectServer(): Promise<{ readonly ok: boolean }>;
  openExternal(url: string): Promise<{ readonly ok: boolean }>;
}

declare global {
  interface Window {
    monicaNimiHost?: MonicaHostBridge;
  }
}

export {};
