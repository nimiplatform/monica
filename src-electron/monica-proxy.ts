import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import path from 'node:path';

export interface MonicaSafeStorageAdapter {
  isEncryptionAvailable(): boolean;
  encryptString(plainText: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

export interface MonicaServerConnectionInfo {
  readonly connected: boolean;
  readonly serverUrl: string | null;
  readonly serverOrigin: string | null;
  readonly basePath: string;
  readonly userName: string | null;
  readonly accountName: string | null;
  readonly hasSavedToken: boolean;
  readonly credentialStorageMode: 'safe-storage' | 'session-only' | 'none';
}

export interface MonicaVerifiedServer {
  readonly serverUrl: string;
  readonly serverOrigin: string;
  readonly basePath: string;
  readonly userName: string;
  readonly accountName: string;
}

interface PersistedConnectionRecord {
  readonly version: 1;
  readonly serverUrl: string;
  readonly serverOrigin: string;
  readonly basePath: string;
  readonly userName: string;
  readonly accountName: string;
  readonly apiTokenEncrypted?: string;
  // Legacy plaintext field (always scrubbed if encountered)
  readonly apiToken?: string;
}

export const MONICA_PROXY_PREFIX = '/monica-proxy/';
export const MONICA_CONFIRM_ACTION_HEADER = 'x-monica-confirm-action';
export const MONICA_CONFIRM_DELETE_VALUE = 'confirm-delete';

const BLOCKED_UPSTREAM_HOSTNAMES = new Set([
  'metadata.google.internal',
  'metadata.goog',
  '169.254.169.254',
  '100.100.100.200',
  '0.0.0.0',
  '::',
]);

const MAX_REQUEST_BODY_BYTES = 2 * 1024 * 1024; // 2 MiB
const UPSTREAM_TIMEOUT_MS = 15_000;

export function isMonicaProxyPathname(pathname: string): boolean {
  return pathname.startsWith(MONICA_PROXY_PREFIX);
}

export function encodeMonicaProxyBaseUrl(serverOrigin: string, rendererOrigin: string): string {
  const cleanOrigin = rendererOrigin.replace(/\/+$/u, '');
  return `${cleanOrigin}${MONICA_PROXY_PREFIX}${encodeURIComponent(serverOrigin)}`;
}

export function validateExternalHttpUrl(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new Error('External URL is required.');
  }
  const parsed = new URL(raw.trim());
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// URLs can be opened externally.');
  }
  return parsed.toString();
}

export function normalizeMonicaServerUrl(raw: string): {
  readonly serverUrl: string;
  readonly serverOrigin: string;
  readonly basePath: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Monica server URL is required.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Invalid Monica server URL. Include http:// or https://.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Monica server URL must use http:// or https://.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Do not embed credentials inside the Monica server URL.');
  }
  assertAllowedUpstreamHost(parsed.hostname);

  let cleanPath = parsed.pathname.replace(/\/+$/u, '');
  if (cleanPath.toLowerCase().endsWith('/api')) {
    cleanPath = cleanPath.slice(0, -4).replace(/\/+$/u, '');
  }
  const serverOrigin = parsed.origin;
  const serverUrl = `${serverOrigin}${cleanPath}`;
  return { serverUrl, serverOrigin, basePath: cleanPath };
}

export function assertAllowedUpstreamHost(hostname: string): void {
  const lower = hostname.trim().toLowerCase().replace(/^\[|\]$/gu, '');
  if (!lower) {
    throw new Error('Monica server hostname is empty.');
  }
  if (BLOCKED_UPSTREAM_HOSTNAMES.has(lower)) {
    throw new Error(`Blocked metadata or unspecified host: ${hostname}`);
  }
  if (net.isIPv4(lower)) {
    const parts = lower.split('.').map((n) => Number.parseInt(n, 10));
    if (parts[0] === 0) {
      throw new Error(`Blocked unspecified IPv4 address: ${hostname}`);
    }
    if (parts[0] === 169 && parts[1] === 254) {
      throw new Error(`Blocked link-local metadata IPv4 address: ${hostname}`);
    }
  } else if (net.isIPv6(lower)) {
    if (lower === '::' || lower.startsWith('fe80:') || lower.startsWith('::ffff:169.254.')) {
      throw new Error(`Blocked link-local or unspecified IPv6 address: ${hostname}`);
    }
  }
}

export function hasSuspiciousPathEncoding(rawPath: string): boolean {
  if (!rawPath) return false;
  const lower = rawPath.toLowerCase();
  if (
    lower.includes('..') ||
    lower.includes('%2e') ||
    lower.includes('%2f') ||
    lower.includes('%5c') ||
    lower.includes('\\') ||
    lower.includes('\0')
  ) {
    return true;
  }
  return false;
}

export class MonicaServerOriginAllowlist {
  private readonly filePath: string;
  private readonly origins = new Set<string>();

  constructor(storageDir: string) {
    this.filePath = path.join(storageDir, 'proxy-allowlist.json');
    this.load();
  }

  private load(): void {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as unknown;
      if (Array.isArray(raw)) {
        for (const item of raw) {
          if (typeof item === 'string') {
            try {
              const u = new URL(item);
              if (u.protocol === 'http:' || u.protocol === 'https:') {
                assertAllowedUpstreamHost(u.hostname);
                this.origins.add(u.origin);
              }
            } catch {
              // Skip invalid saved entries.
            }
          }
        }
      }
    } catch {
      // Ignore corrupted allowlist file.
    }
  }

  private save(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      fs.writeFileSync(this.filePath, `${JSON.stringify([...this.origins], null, 2)}\n`, 'utf8');
    } catch {
      // Ignore write failures in read-only environments.
    }
  }

  allow(origin: string): void {
    const parsed = new URL(origin);
    assertAllowedUpstreamHost(parsed.hostname);
    this.origins.add(parsed.origin);
    this.save();
  }

  has(origin: string): boolean {
    try {
      const parsed = new URL(origin);
      return this.origins.has(parsed.origin);
    } catch {
      return false;
    }
  }

  remove(origin: string): void {
    this.origins.delete(origin);
    this.save();
  }

  clear(): void {
    this.origins.clear();
    this.save();
  }

  list(): readonly string[] {
    return [...this.origins];
  }
}

export class MonicaConnectionStore {
  private readonly filePath: string;
  private readonly safeStorage: MonicaSafeStorageAdapter | null;
  private record: PersistedConnectionRecord | null = null;
  private sessionToken: string | null = null;
  private storageMode: 'safe-storage' | 'session-only' | 'none' = 'none';

  constructor(storageDir: string, safeStorage: MonicaSafeStorageAdapter | null = null) {
    this.filePath = path.join(storageDir, 'connection.json');
    this.safeStorage = safeStorage;
    this.load();
  }

  private load(): void {
    try {
      if (!fs.existsSync(this.filePath)) return;
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as unknown;
      if (!raw || typeof raw !== 'object') return;
      const obj = raw as Partial<PersistedConnectionRecord>;
      if (typeof obj.serverUrl !== 'string' || typeof obj.serverOrigin !== 'string') return;
      const normalized = normalizeMonicaServerUrl(obj.serverUrl);

      let hadLegacyPlaintext = false;
      if (typeof obj.apiToken === 'string' && obj.apiToken.length > 0) {
        hadLegacyPlaintext = true;
      }

      this.record = {
        version: 1,
        serverUrl: normalized.serverUrl,
        serverOrigin: normalized.serverOrigin,
        basePath: normalized.basePath,
        userName: typeof obj.userName === 'string' ? obj.userName : '',
        accountName: typeof obj.accountName === 'string' ? obj.accountName : '',
        ...(typeof obj.apiTokenEncrypted === 'string' && obj.apiTokenEncrypted.length > 0
          ? { apiTokenEncrypted: obj.apiTokenEncrypted }
          : {}),
      };

      if (this.record.apiTokenEncrypted && this.safeStorage?.isEncryptionAvailable()) {
        try {
          const decrypted = this.safeStorage.decryptString(
            Buffer.from(this.record.apiTokenEncrypted, 'base64'),
          );
          if (decrypted.trim()) {
            this.sessionToken = decrypted.trim();
            this.storageMode = 'safe-storage';
          }
        } catch {
          this.sessionToken = null;
          this.storageMode = 'none';
        }
      }

      if (hadLegacyPlaintext) {
        this.persistRecord();
      }
    } catch {
      this.record = null;
      this.sessionToken = null;
      this.storageMode = 'none';
    }
  }

  private persistRecord(): void {
    if (!this.record) {
      try {
        if (fs.existsSync(this.filePath)) {
          fs.unlinkSync(this.filePath);
        }
      } catch {
        // Ignore cleanup failure.
      }
      return;
    }
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const toWrite: PersistedConnectionRecord = {
        version: 1,
        serverUrl: this.record.serverUrl,
        serverOrigin: this.record.serverOrigin,
        basePath: this.record.basePath,
        userName: this.record.userName,
        accountName: this.record.accountName,
        ...(this.record.apiTokenEncrypted
          ? { apiTokenEncrypted: this.record.apiTokenEncrypted }
          : {}),
      };
      fs.writeFileSync(this.filePath, `${JSON.stringify(toWrite, null, 2)}\n`, 'utf8');
    } catch {
      // Ignore write failures in read-only test contexts.
    }
  }

  saveConnection(verified: MonicaVerifiedServer, apiToken: string): MonicaServerConnectionInfo {
    const cleanToken = apiToken.trim();
    if (!cleanToken) {
      throw new Error('Monica API Bearer token is required.');
    }
    this.sessionToken = cleanToken;

    let apiTokenEncrypted: string | undefined;
    if (this.safeStorage?.isEncryptionAvailable()) {
      apiTokenEncrypted = this.safeStorage.encryptString(cleanToken).toString('base64');
      this.storageMode = 'safe-storage';
    } else {
      this.storageMode = 'session-only';
    }

    this.record = {
      version: 1,
      serverUrl: verified.serverUrl,
      serverOrigin: verified.serverOrigin,
      basePath: verified.basePath,
      userName: verified.userName,
      accountName: verified.accountName,
      ...(apiTokenEncrypted ? { apiTokenEncrypted } : {}),
    };
    this.persistRecord();
    return this.getInfo();
  }

  clearConnection(): void {
    this.record = null;
    this.sessionToken = null;
    this.storageMode = 'none';
    this.persistRecord();
  }

  getInfo(): MonicaServerConnectionInfo {
    const connected = Boolean(this.record && this.sessionToken);
    return {
      connected,
      serverUrl: this.record?.serverUrl ?? null,
      serverOrigin: this.record?.serverOrigin ?? null,
      basePath: this.record?.basePath ?? '',
      userName: this.record?.userName ?? null,
      accountName: this.record?.accountName ?? null,
      hasSavedToken: Boolean(this.sessionToken),
      credentialStorageMode: this.sessionToken ? this.storageMode : 'none',
    };
  }

  getTokenForOrigin(origin: string): string | null {
    if (!this.record || !this.sessionToken) return null;
    return this.record.serverOrigin === origin ? this.sessionToken : null;
  }

  getBasePathnameForOrigin(origin: string): string | null {
    if (!this.record) return null;
    return this.record.serverOrigin === origin ? this.record.basePath : null;
  }
}

export interface MonicaSafetyCheckResult {
  readonly allowed: boolean;
  readonly status?: number;
  readonly reason?: string;
}

const BLOCKED_ADMIN_PREFIXES = [
  '/api/account',
  '/api/users',
  '/api/settings',
  '/api/auditlogs',
  '/api/compliance',
  '/api/oauth',
];

const ALLOWED_MUTATION_PREFIXES = [
  '/api/contacts',
  '/api/notes',
  '/api/reminders',
  '/api/activities',
  '/api/tasks',
  '/api/journal',
  '/api/gifts',
  '/api/calls',
  '/api/debts',
  '/api/relationships',
  '/api/tags',
];

export function enforceMonicaSafetyPolicy(input: {
  readonly method: string;
  readonly relativeApiPath: string;
  readonly confirmActionHeader?: string | null;
}): MonicaSafetyCheckResult {
  const method = input.method.toUpperCase();
  const relPath = input.relativeApiPath;

  if (!relPath.startsWith('/api/')) {
    return {
      allowed: false,
      status: 403,
      reason: 'Proxy only permits Monica REST API endpoints under /api/*.',
    };
  }

  const lowerPath = relPath.toLowerCase();
  for (const blocked of BLOCKED_ADMIN_PREFIXES) {
    if (lowerPath === blocked || lowerPath.startsWith(`${blocked}/`)) {
      return {
        allowed: false,
        status: 403,
        reason: `Blocked sensitive Monica administrative endpoint (${blocked}).`,
      };
    }
  }

  if (method === 'GET' || method === 'HEAD') {
    return { allowed: true };
  }

  if (method === 'DELETE') {
    if (input.confirmActionHeader?.trim() !== MONICA_CONFIRM_DELETE_VALUE) {
      return {
        allowed: false,
        status: 403,
        reason: `Destructive DELETE requires explicit confirmation header (${MONICA_CONFIRM_ACTION_HEADER}: ${MONICA_CONFIRM_DELETE_VALUE}).`,
      };
    }
    const isPermittedResource = ALLOWED_MUTATION_PREFIXES.some(
      (prefix) => lowerPath === prefix || lowerPath.startsWith(`${prefix}/`),
    );
    if (!isPermittedResource) {
      return {
        allowed: false,
        status: 403,
        reason: `DELETE is not permitted on ${relPath}.`,
      };
    }
    return { allowed: true };
  }

  if (method === 'POST' || method === 'PUT' || method === 'PATCH') {
    const isPermittedResource = ALLOWED_MUTATION_PREFIXES.some(
      (prefix) => lowerPath === prefix || lowerPath.startsWith(`${prefix}/`),
    );
    if (!isPermittedResource) {
      return {
        allowed: false,
        status: 403,
        reason: `${method} is not permitted on ${relPath}.`,
      };
    }
    return { allowed: true };
  }

  return {
    allowed: false,
    status: 405,
    reason: `HTTP method ${method} is not supported by Monica proxy.`,
  };
}

export async function performDirectMonicaRequest(input: {
  readonly url: string;
  readonly method: string;
  readonly token: string;
  readonly body?: Buffer | string;
  readonly contentType?: string;
  readonly timeoutMs?: number;
}): Promise<{
  readonly status: number;
  readonly headers: Record<string, string>;
  readonly body: Buffer;
}> {
  const parsed = new URL(input.url);
  assertAllowedUpstreamHost(parsed.hostname);
  const transport = parsed.protocol === 'https:' ? https : http;
  const bodyBuf =
    input.body === undefined
      ? undefined
      : Buffer.isBuffer(input.body)
        ? input.body
        : Buffer.from(input.body, 'utf8');

  const headers: Record<string, string> = {
    Authorization: `Bearer ${input.token}`,
    Accept: 'application/json',
    'User-Agent': 'Monica-Nimi-Companion/1.0',
  };
  if (input.contentType) {
    headers['Content-Type'] = input.contentType;
  }
  if (bodyBuf && bodyBuf.length > 0) {
    headers['Content-Length'] = String(bodyBuf.length);
  }

  return new Promise((resolve, reject) => {
    const req = transport.request(
      {
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || undefined,
        path: `${parsed.pathname}${parsed.search}`,
        method: input.method.toUpperCase(),
        headers,
        timeout: input.timeoutMs ?? UPSTREAM_TIMEOUT_MS,
      },
      (res) => {
        const chunks: Buffer[] = [];
        let total = 0;
        res.on('data', (chunk: Buffer) => {
          total += chunk.length;
          if (total > 8 * 1024 * 1024) {
            res.destroy(new Error('Upstream Monica response exceeded 8 MiB limit.'));
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => {
          const outHeaders: Record<string, string> = {};
          for (const [k, v] of Object.entries(res.headers)) {
            if (typeof v === 'string') {
              outHeaders[k.toLowerCase()] = v;
            } else if (Array.isArray(v) && v.length > 0) {
              outHeaders[k.toLowerCase()] = v.join(', ');
            }
          }
          resolve({
            status: res.statusCode ?? 502,
            headers: outHeaders,
            body: Buffer.concat(chunks),
          });
        });
        res.on('error', reject);
      },
    );

    req.on('timeout', () => {
      req.destroy(new Error('Timed out connecting to Monica server.'));
    });
    req.on('error', reject);

    if (bodyBuf && bodyBuf.length > 0) {
      req.write(bodyBuf);
    }
    req.end();
  });
}

export async function verifyMonicaServerConnection(
  rawServerUrl: string,
  apiToken: string,
): Promise<MonicaVerifiedServer> {
  const normalized = normalizeMonicaServerUrl(rawServerUrl);
  const cleanToken = apiToken.trim();
  if (!cleanToken) {
    throw new Error('Monica Personal Access Token (Bearer token) is required.');
  }

  const meUrl = `${normalized.serverUrl}/api/me`;
  const meResp = await performDirectMonicaRequest({
    url: meUrl,
    method: 'GET',
    token: cleanToken,
  });

  if (meResp.status === 401 || meResp.status === 403) {
    throw new Error('Monica rejected the Bearer API token (HTTP 401/403). Check your Personal Access Token.');
  }

  if (meResp.status >= 200 && meResp.status < 300) {
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(meResp.body.toString('utf8')) as unknown;
    } catch {
      throw new Error('Monica /api/me returned invalid JSON. Verify your Monica server URL.');
    }
    const obj = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    const data = obj?.data && typeof obj.data === 'object'
      ? (obj.data as Record<string, unknown>)
      : obj;
    const firstName = typeof data?.first_name === 'string' ? data.first_name.trim() : '';
    const lastName = typeof data?.last_name === 'string' ? data.last_name.trim() : '';
    const fullName =
      [firstName, lastName].filter(Boolean).join(' ')
      || (typeof data?.name === 'string' ? data.name.trim() : '')
      || 'Monica User';
    const accountObj =
      data?.account && typeof data.account === 'object'
        ? (data.account as Record<string, unknown>)
        : null;
    const accountName =
      (typeof accountObj?.name === 'string' && accountObj.name.trim())
      || new URL(normalized.serverOrigin).host;
    return {
      serverUrl: normalized.serverUrl,
      serverOrigin: normalized.serverOrigin,
      basePath: normalized.basePath,
      userName: fullName,
      accountName,
    };
  }

  if (meResp.status === 404) {
    const contactsResp = await performDirectMonicaRequest({
      url: `${normalized.serverUrl}/api/contacts?limit=1`,
      method: 'GET',
      token: cleanToken,
    });
    if (contactsResp.status === 401 || contactsResp.status === 403) {
      throw new Error('Monica rejected the Bearer API token (HTTP 401/403).');
    }
    if (contactsResp.status >= 200 && contactsResp.status < 300) {
      let parsed: unknown = null;
      try {
        parsed = JSON.parse(contactsResp.body.toString('utf8')) as unknown;
      } catch {
        throw new Error('Monica /api/contacts returned invalid JSON.');
      }
      if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as Record<string, unknown>).data)) {
        throw new Error('Unexpected response from Monica /api/contacts.');
      }
      return {
        serverUrl: normalized.serverUrl,
        serverOrigin: normalized.serverOrigin,
        basePath: normalized.basePath,
        userName: 'Monica User',
        accountName: new URL(normalized.serverOrigin).host,
      };
    }
    throw new Error(`Monica server verification failed (HTTP ${contactsResp.status}).`);
  }

  throw new Error(`Monica server verification failed (HTTP ${meResp.status}).`);
}

export function parseMonicaProxyPathname(
  rawPathname: string,
  search: string,
): {
  readonly targetOrigin: string;
  readonly apiPath: string;
  readonly search: string;
} | null {
  if (!rawPathname.startsWith(MONICA_PROXY_PREFIX)) return null;
  const rest = rawPathname.slice(MONICA_PROXY_PREFIX.length);
  const slashIdx = rest.indexOf('/');
  if (slashIdx <= 0) return null;

  let targetOrigin: string;
  try {
    targetOrigin = decodeURIComponent(rest.slice(0, slashIdx));
  } catch {
    return null;
  }

  const rawApiPath = rest.slice(slashIdx);
  if (hasSuspiciousPathEncoding(rawApiPath)) {
    return null;
  }

  let decodedOrigin: URL;
  try {
    decodedOrigin = new URL(targetOrigin);
    if (decodedOrigin.protocol !== 'http:' && decodedOrigin.protocol !== 'https:') {
      return null;
    }
    assertAllowedUpstreamHost(decodedOrigin.hostname);
  } catch {
    return null;
  }

  return {
    targetOrigin: decodedOrigin.origin,
    apiPath: rawApiPath,
    search,
  };
}

export interface MonicaProxyHandlerOptions {
  readonly allowlist: MonicaServerOriginAllowlist;
  readonly getTokenForOrigin: (origin: string) => string | null;
  readonly getBasePathnameForOrigin: (origin: string) => string | null;
  readonly rendererOrigin: string;
}

export async function handleMonicaProxyRequest(
  request: Request,
  options: MonicaProxyHandlerOptions,
): Promise<Response> {
  const reqOrigin = request.headers.get('origin');
  if (reqOrigin && reqOrigin !== options.rendererOrigin) {
    return Response.json(
      { error: 'Forbidden cross-origin Monica proxy request.' },
      { status: 403, headers: { 'cache-control': 'no-store' } },
    );
  }

  const url = new URL(request.url);
  // Also guard against raw un-normalized '..' or '%2f' in raw URL string!
  const rawAfterHost = request.url.replace(/^[a-z]+:\/\/[^/]+/iu, '');
  const rawPathPart = rawAfterHost.split('?', 1)[0] ?? url.pathname;
  const parsed = parseMonicaProxyPathname(rawPathPart, url.search);
  if (!parsed) {
    return Response.json(
      { error: 'Invalid or unsafe Monica proxy path.' },
      { status: 400, headers: { 'cache-control': 'no-store' } },
    );
  }

  if (!options.allowlist.has(parsed.targetOrigin)) {
    return Response.json(
      { error: `Monica origin is not allowlisted: ${parsed.targetOrigin}` },
      { status: 403, headers: { 'cache-control': 'no-store' } },
    );
  }

  const token = options.getTokenForOrigin(parsed.targetOrigin);
  if (!token) {
    return Response.json(
      { error: 'Monica server is not connected or Bearer token is unavailable.' },
      { status: 401, headers: { 'cache-control': 'no-store' } },
    );
  }

  const method = request.method.toUpperCase();
  const confirmHeader = request.headers.get(MONICA_CONFIRM_ACTION_HEADER);

  const safety = enforceMonicaSafetyPolicy({
    method,
    relativeApiPath: parsed.apiPath,
    confirmActionHeader: confirmHeader,
  });
  if (!safety.allowed) {
    return Response.json(
      { error: safety.reason ?? 'Blocked by Monica companion safety policy.' },
      { status: safety.status ?? 403, headers: { 'cache-control': 'no-store' } },
    );
  }

  let bodyBuf: Buffer | undefined;
  if (method !== 'GET' && method !== 'HEAD') {
    const ab = await request.arrayBuffer();
    if (ab.byteLength > MAX_REQUEST_BODY_BYTES) {
      return Response.json(
        { error: 'Request payload exceeds 2 MiB limit.' },
        { status: 413, headers: { 'cache-control': 'no-store' } },
      );
    }
    if (ab.byteLength > 0) {
      bodyBuf = Buffer.from(ab);
    }
  }

  const basePath = options.getBasePathnameForOrigin(parsed.targetOrigin) ?? '';
  const upstreamUrl = `${parsed.targetOrigin}${basePath}${parsed.apiPath}${parsed.search}`;

  try {
    const upstream = await performDirectMonicaRequest({
      url: upstreamUrl,
      method,
      token,
      body: bodyBuf,
      contentType: request.headers.get('content-type') ?? 'application/json',
    });

    if (upstream.status >= 300 && upstream.status < 400 && upstream.headers.location) {
      return Response.json(
        { error: 'Upstream Monica redirect blocked by proxy safety policy.' },
        { status: 502, headers: { 'cache-control': 'no-store' } },
      );
    }

    const responseBody = upstream.status === 204 ? null : new Uint8Array(upstream.body);
    return new Response(responseBody, {
      status: upstream.status,
      headers: {
        'content-type': upstream.headers['content-type'] ?? 'application/json; charset=utf-8',
        'cache-control': 'no-store',
      },
    });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Failed to reach Monica server.' },
      { status: 502, headers: { 'cache-control': 'no-store' } },
    );
  }
}
