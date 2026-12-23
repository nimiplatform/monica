import { configureNimiElectronAppHostProfile } from '@nimiplatform/kit/shell/electron/host-profile';
import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  net,
  protocol,
  safeStorage,
  session,
  shell,
  webContents,
} from 'electron';
import { existsSync, statSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { NimiAppIntegrationProvider } from '@nimiplatform/sdk/app';
import { MonicaContactsCompanion } from './monica-contacts-companion.js';
import {
  encodeMonicaProxyBaseUrl,
  handleMonicaProxyRequest,
  isMonicaProxyPathname,
  MonicaConnectionStore,
  MonicaServerOriginAllowlist,
  validateExternalHttpUrl,
  verifyMonicaServerConnection,
  type MonicaSafeStorageAdapter,
} from './monica-proxy.js';

declare const __NIMI_ELECTRON_PRODUCTION__: boolean;

try {
  configureNimiElectronAppHostProfile(app);
} catch (error) {
  process.stderr.write(
    `[nimi-app-host-profile] ${error instanceof Error ? error.message : String(error)}\n`,
  );
  app.exit(78);
  throw error;
}

const {
  createNimiElectronAppChromeHost,
  isAllowedElectronRendererUrl,
  NIMI_ELECTRON_APP_ASSET_PROTOCOL_REGISTRATION,
  registerNimiElectronAppBridge,
} = await import('@nimiplatform/kit/shell/electron/main');

const APP_ID = 'io.github.nimiplatform.monica';
const NATIVE_BUNDLE_IDENTIFIER = 'ai.nimi.apps.io.github.nimiplatform.monica';
const COMPANION_STORAGE_DIR = 'monica-companion';
const IS_PRODUCTION_BUNDLE =
  typeof __NIMI_ELECTRON_PRODUCTION__ !== 'undefined' && __NIMI_ELECTRON_PRODUCTION__;

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(currentDir, '..');
const appIconPath = path.join(
  currentDir,
  process.platform === 'win32'
    ? 'app-icon.ico'
    : process.platform === 'darwin'
      ? 'app-icon-macos.png'
      : 'app-icon.png',
);
if (IS_PRODUCTION_BUNDLE && !existsSync(appIconPath)) {
  throw new Error('Packaged App icon is missing.');
}
const windowIcon = existsSync(appIconPath) ? appIconPath : undefined;
const preloadPath = path.join(currentDir, 'preload.cjs');
const productionRendererUrl = 'https://monica.invalid/';
const developmentRendererUrl = readDevelopmentRendererUrl();
const rendererUrl = developmentRendererUrl || productionRendererUrl;
const allowedRendererUrls = [rendererUrl];

let resettingRenderer = false;
let quitting = false;
let allowlist: MonicaServerOriginAllowlist | undefined;
let connectionStore: MonicaConnectionStore | undefined;
let companion: MonicaContactsCompanion | undefined;

app.setName('Monica');
if (process.platform === 'win32') {
  app.setAppUserModelId(
    IS_PRODUCTION_BUNDLE ? NATIVE_BUNDLE_IDENTIFIER : `ai.nimi.dev.apps.${APP_ID}`,
  );
}

const chromeHost = createNimiElectronAppChromeHost({
  allowedRendererUrls,
  app,
  menu: {
    buildFromTemplate: (template) =>
      Menu.buildFromTemplate(template as Electron.MenuItemConstructorOptions[]),
    setApplicationMenu: (menu) => Menu.setApplicationMenu(menu as Electron.Menu | null),
  },
  metadata: { name: 'Monica', version: '1.0.0' },
  titleBarStyle: 'native',
});

protocol.registerSchemesAsPrivileged([NIMI_ELECTRON_APP_ASSET_PROTOCOL_REGISTRATION]);

function assertAllowedIpcSender(event: Electron.IpcMainInvokeEvent): void {
  const senderUrl = event.senderFrame?.url || event.sender.getURL();
  if (!isAllowedElectronRendererUrl(senderUrl, allowedRendererUrls)) {
    throw new Error('Unauthorized renderer origin.');
  }
}

const electronSafeStorageAdapter: MonicaSafeStorageAdapter = {
  isEncryptionAvailable: () => {
    try {
      return safeStorage.isEncryptionAvailable();
    } catch {
      return false;
    }
  },
  encryptString: (plaintext) => safeStorage.encryptString(plaintext),
  decryptString: (encrypted) => safeStorage.decryptString(encrypted),
};

void app.whenReady().then(async () => {
  if (process.platform === 'darwin' && !IS_PRODUCTION_BUNDLE && windowIcon) {
    app.dock?.setIcon(windowIcon);
  }

  const companionDir = path.join(app.getPath('userData'), COMPANION_STORAGE_DIR);
  allowlist = new MonicaServerOriginAllowlist(companionDir);
  connectionStore = new MonicaConnectionStore(companionDir, electronSafeStorageAdapter);
  companion = new MonicaContactsCompanion(connectionStore);

  const initialInfo = connectionStore.getInfo();
  allowlist.clear();
  if (initialInfo.connected && initialInfo.serverOrigin) {
    allowlist.allow(initialInfo.serverOrigin);
  }

  registerNimiElectronAppBridge({
    allowedRendererUrls,
    appId: APP_ID,
    assetMediaPlatform: {
      protocol,
      webContents,
      webRequest: session.defaultSession.webRequest,
    },
    chromeHost,
    ipcMain,
    onSessionReady: (services) => {
      companion?.stop();
      if (!companion) return;
      const integration = services.integration as Partial<NimiAppIntegrationProvider> | undefined;
      if (
        integration &&
        typeof integration.registerProvider === 'function' &&
        typeof integration.pollProvider === 'function' &&
        typeof integration.completeProvider === 'function' &&
        typeof integration.unregisterProvider === 'function'
      ) {
        companion.start(integration as NimiAppIntegrationProvider);
      }
    },
    onSessionInvalidated: () => {
      companion?.stop();
      // Destroy & recreate renderer window on revocation / sign-out / account switch so zero in-memory PII survives!
      resetAccountScopedRenderer();
    },
  });

  const renderer = new URL(rendererUrl);

  ipcMain.handle('monica:get-connection-status', async (event) => {
    assertAllowedIpcSender(event);
    if (!connectionStore) return null;
    const info = connectionStore.getInfo();
    return {
      ...info,
      proxyBaseUrl:
        info.connected && info.serverOrigin
          ? encodeMonicaProxyBaseUrl(info.serverOrigin, renderer.origin)
          : null,
    };
  });

  ipcMain.handle(
    'monica:test-connection',
    async (event, payload: { serverUrl?: unknown; apiToken?: unknown }) => {
      assertAllowedIpcSender(event);
      try {
        const verified = await verifyMonicaServerConnection(
          typeof payload?.serverUrl === 'string' ? payload.serverUrl : '',
          typeof payload?.apiToken === 'string' ? payload.apiToken : '',
        );
        return {
          ok: true,
          serverUrl: verified.serverUrl,
          serverOrigin: verified.serverOrigin,
          userName: verified.userName,
          accountName: verified.accountName,
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Monica connection test failed.',
        };
      }
    },
  );

  ipcMain.handle(
    'monica:connect-server',
    async (event, payload: { serverUrl?: unknown; apiToken?: unknown }) => {
      assertAllowedIpcSender(event);
      if (!connectionStore || !allowlist) {
        throw new Error('Monica companion store is not initialized.');
      }
      try {
        const serverUrl = typeof payload?.serverUrl === 'string' ? payload.serverUrl : '';
        const apiToken = typeof payload?.apiToken === 'string' ? payload.apiToken : '';
        const verified = await verifyMonicaServerConnection(serverUrl, apiToken);
        allowlist.clear();
        allowlist.allow(verified.serverOrigin);
        const info = connectionStore.saveConnection(verified, apiToken);
        return {
          ok: true,
          status: {
            ...info,
            proxyBaseUrl: encodeMonicaProxyBaseUrl(verified.serverOrigin, renderer.origin),
          },
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Failed to connect to Monica server.',
        };
      }
    },
  );

  ipcMain.handle('monica:disconnect-server', async (event) => {
    assertAllowedIpcSender(event);
    connectionStore?.clearConnection();
    allowlist?.clear();
    return { ok: true };
  });

  ipcMain.handle('monica:open-external', async (event, payload: { url?: unknown }) => {
    assertAllowedIpcSender(event);
    const safeUrl = validateExternalHttpUrl(payload?.url);
    await shell.openExternal(safeUrl);
    return { ok: true };
  });

  protocol.handle(renderer.protocol.slice(0, -1), async (request) => {
    const url = new URL(request.url);
    if (url.host !== renderer.host) return new Response(null, { status: 403 });

    if (isMonicaProxyPathname(url.pathname)) {
      if (!allowlist || !connectionStore) {
        return Response.json({ error: 'Monica companion proxy is not ready.' }, { status: 503 });
      }
      return handleMonicaProxyRequest(request, {
        allowlist,
        getTokenForOrigin: (origin) => connectionStore?.getTokenForOrigin(origin) ?? null,
        getBasePathnameForOrigin: (origin) =>
          connectionStore?.getBasePathnameForOrigin(origin) ?? null,
        rendererOrigin: renderer.origin,
      });
    }

    if (developmentRendererUrl) {
      return net.fetch(request, { bypassCustomProtocolHandlers: true });
    }

    const baseDir = path.join(appRoot, 'dist', 'renderer');
    if (url.pathname === '/' || url.pathname === '/index.html') {
      const indexFile = path.join(baseDir, 'index.html');
      if (!existsSync(indexFile)) return new Response(null, { status: 404 });
      const rawHtml = await readFile(indexFile, 'utf8');
      return new Response(rawHtml, {
        headers: {
          'cache-control': 'no-store',
          'content-type': 'text/html; charset=utf-8',
        },
        status: 200,
      });
    }

    let requestedPath: string;
    try {
      requestedPath = decodeURIComponent(url.pathname);
    } catch {
      return new Response(null, { status: 400 });
    }
    if (requestedPath.includes('\0')) return new Response(null, { status: 400 });
    const resolvedFile = path.resolve(baseDir, `.${requestedPath}`);
    const normalizedBase = path.resolve(baseDir);
    const within =
      process.platform === 'win32'
        ? resolvedFile.toLowerCase().startsWith(`${normalizedBase.toLowerCase()}${path.sep}`)
        : resolvedFile.startsWith(`${normalizedBase}${path.sep}`);
    if (within && existsSync(resolvedFile) && statSync(resolvedFile).isFile()) {
      return net.fetch(pathToFileURL(resolvedFile).href);
    }
    return new Response(null, { status: 404 });
  });

  await createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) void createMainWindow();
  });
});

app.on('window-all-closed', () => {
  if (
    process.platform !== 'darwin' &&
    !resettingRenderer &&
    BrowserWindow.getAllWindows().length === 0
  ) {
    app.quit();
  }
});

app.on('before-quit', () => {
  quitting = true;
  companion?.stop();
  companion = undefined;
});

async function createMainWindow(): Promise<void> {
  const win = new BrowserWindow({
    autoHideMenuBar: true,
    height: 860,
    icon: windowIcon,
    minHeight: 620,
    minWidth: 720,
    title: 'Monica',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: preloadPath,
      sandbox: true,
    },
    width: 1320,
  });
  chromeHost.bindWindow(win);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      const parsed = new URL(targetUrl);
      if (
        !isAllowedElectronRendererUrl(targetUrl, allowedRendererUrls) ||
        isMonicaProxyPathname(parsed.pathname)
      ) {
        event.preventDefault();
      }
    } catch {
      event.preventDefault();
    }
  });
  try {
    await win.loadURL(rendererUrl);
  } catch (error) {
    if (!win.isDestroyed()) throw error;
  }
}

function readDevelopmentRendererUrl(): string {
  const flag = '--nimi-dev-renderer-url';
  const prefix = '--nimi-dev-renderer-url=';
  const hasDevArg = process.argv.some((v) => v === flag || v.startsWith(prefix));
  if (IS_PRODUCTION_BUNDLE && hasDevArg) {
    throw new Error('The production Electron bundle rejects --nimi-dev-renderer-url.');
  }
  if (process.argv.includes(flag)) throw new Error('Nimi development renderer URL is missing.');
  const values = process.argv.filter((v) => v.startsWith(prefix));
  if (values.length === 0) return '';
  if (values.length !== 1) throw new Error('Nimi development renderer URL must be singular.');
  const parsed = new URL(values[0]!.slice(prefix.length));
  if (
    parsed.protocol !== 'http:' ||
    !['127.0.0.1', '::1', '[::1]', 'localhost'].includes(parsed.hostname.toLowerCase()) ||
    !parsed.port ||
    parsed.username ||
    parsed.password ||
    (parsed.pathname !== '/' && parsed.pathname !== '') ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error('Nimi development renderer URL must be exact loopback.');
  }
  return parsed.origin;
}

function resetAccountScopedRenderer(): void {
  const windows = BrowserWindow.getAllWindows();
  if (quitting || windows.length === 0) return;
  resettingRenderer = true;
  try {
    for (const win of windows) win.destroy();
    void createMainWindow().catch((error: unknown) => {
      process.stderr.write(
        `[nimi-app-session-reset] ${error instanceof Error ? error.message : String(error)}\n`,
      );
    });
  } finally {
    resettingRenderer = false;
  }
}
