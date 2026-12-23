// @vitest-environment node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { queryLiveMonicaUpcomingReminders } from '../src-electron/monica-contacts-companion';
import {
  encodeMonicaProxyBaseUrl,
  handleMonicaProxyRequest,
  MONICA_CONFIRM_ACTION_HEADER,
  MONICA_CONFIRM_DELETE_VALUE,
  MonicaConnectionStore,
  MonicaServerOriginAllowlist,
  normalizeMonicaServerUrl,
  verifyMonicaServerConnection,
  type MonicaSafeStorageAdapter,
} from '../src-electron/monica-proxy';
import {
  createMonicaActivity,
  createMonicaContact,
  createMonicaGift,
  createMonicaJournalEntry,
  createMonicaNote,
  createMonicaReminder,
  createMonicaTask,
  deleteMonicaResource,
  searchMonicaContacts,
  syncMonicaServerState,
  updateMonicaContact,
  updateMonicaTask,
} from '../src/crm/monica-api';
import { startMonicaTestServer, type MonicaTestServerHandle } from './monica-test-server';

function createMockSafeStorage(available = true): MonicaSafeStorageAdapter {
  return {
    isEncryptionAvailable: () => available,
    encryptString: (plain) => Buffer.from(`enc:${Buffer.from(plain, 'utf8').toString('base64')}`, 'utf8'),
    decryptString: (buf) => {
      const s = buf.toString('utf8');
      if (!s.startsWith('enc:')) throw new Error('bad ciphertext');
      return Buffer.from(s.slice(4), 'base64').toString('utf8');
    },
  };
}

describe('Monica REST API loopback protocol, safeStorage protection, proxy safety & companion privacy', () => {
  let tmpDir: string;
  let server: MonicaTestServerHandle;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monica-nimi-test-'));
    server = await startMonicaTestServer();
  });

  afterEach(async () => {
    await server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('verifies Bearer token against real /api/me and rejects invalid tokens with 401', async () => {
    const verified = await verifyMonicaServerConnection(server.baseUrl, server.token);
    expect(verified.serverOrigin).toBe(server.origin);
    expect(verified.userName).toBe('Grace Hopper');
    expect(verified.accountName).toBe('Grace Personal CRM');

    await expect(
      verifyMonicaServerConnection(server.baseUrl, 'wrong-bearer-token'),
    ).rejects.toThrow(/401|403/i);
  });

  it('encrypts Bearer token via safeStorage, supports session-only fallback, and scrubs legacy plaintext', async () => {
    const verified = await verifyMonicaServerConnection(server.baseUrl, server.token);

    // 1. safeStorage encrypted persistence (ZERO plaintext token on disk)
    const store = new MonicaConnectionStore(tmpDir, createMockSafeStorage(true));
    const saved = store.saveConnection(verified, server.token);
    expect(saved.connected).toBe(true);
    expect(saved.credentialStorageMode).toBe('safe-storage');

    const diskContent = fs.readFileSync(path.join(tmpDir, 'connection.json'), 'utf8');
    expect(diskContent).not.toContain(server.token);
    expect(diskContent).toContain('apiTokenEncrypted');

    // Reload decrypts seamlessly
    const reloaded = new MonicaConnectionStore(tmpDir, createMockSafeStorage(true));
    expect(reloaded.getTokenForOrigin(server.origin)).toBe(server.token);

    // 2. Session-only fallback when OS encryption is unavailable
    const sessionDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monica-session-only-'));
    try {
      const sessionStore = new MonicaConnectionStore(sessionDir, createMockSafeStorage(false));
      const info = sessionStore.saveConnection(verified, server.token);
      expect(info.credentialStorageMode).toBe('session-only');
      const rawDisk = fs.readFileSync(path.join(sessionDir, 'connection.json'), 'utf8');
      expect(rawDisk).not.toContain(server.token);
      expect(rawDisk).not.toContain('apiTokenEncrypted');
    } finally {
      fs.rmSync(sessionDir, { recursive: true, force: true });
    }

    // 3. Legacy plaintext apiToken is immediately purged on load
    const legacyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monica-legacy-'));
    try {
      fs.writeFileSync(
        path.join(legacyDir, 'connection.json'),
        JSON.stringify({
          version: 1,
          serverUrl: server.baseUrl,
          serverOrigin: server.origin,
          basePath: '',
          userName: 'Grace',
          accountName: 'Legacy',
          apiToken: 'plaintext-secret-must-be-scrubbed',
        }),
        'utf8',
      );
      const scrubbed = new MonicaConnectionStore(legacyDir, createMockSafeStorage(true));
      expect(scrubbed.getInfo().connected).toBe(false);
      const afterScrub = fs.readFileSync(path.join(legacyDir, 'connection.json'), 'utf8');
      expect(afterScrub).not.toContain('plaintext-secret-must-be-scrubbed');
    } finally {
      fs.rmSync(legacyDir, { recursive: true, force: true });
    }
  });

  it('performs full Monica REST API CRUD over scoped proxy and enforces safety guards', async () => {
    const rendererOrigin = 'https://monica.invalid';
    const verified = await verifyMonicaServerConnection(server.baseUrl, server.token);
    const allowlist = new MonicaServerOriginAllowlist(tmpDir);
    allowlist.allow(verified.serverOrigin);
    const store = new MonicaConnectionStore(tmpDir, createMockSafeStorage(true));
    store.saveConnection(verified, server.token);

    const proxyBaseUrl = encodeMonicaProxyBaseUrl(verified.serverOrigin, rendererOrigin);
    const proxyFetch: typeof fetch = async (input, init) => {
      const req = new Request(String(input), init);
      return handleMonicaProxyRequest(req, {
        allowlist,
        getTokenForOrigin: (origin) => store.getTokenForOrigin(origin),
        getBasePathnameForOrigin: (origin) => store.getBasePathnameForOrigin(origin),
        rendererOrigin,
      });
    };

    // 1. Sync full CRM state from live Monica endpoints
    const synced = await syncMonicaServerState(
      proxyBaseUrl,
      { vaultName: verified.accountName, ownerName: verified.userName },
      proxyFetch,
    );
    expect(synced.contacts).toHaveLength(1);
    expect(synced.contacts[0]?.firstName).toBe('Ada');
    expect(synced.notes).toHaveLength(1);
    expect(synced.reminders).toHaveLength(1);
    expect(synced.activities).toHaveLength(1);
    expect(synced.tasks).toHaveLength(1);
    expect(synced.journal).toHaveLength(1);
    expect(synced.gifts).toHaveLength(1);

    // 2. Search contacts via /api/contacts?query=...
    const found = await searchMonicaContacts(proxyBaseUrl, 'Lovelace', proxyFetch);
    expect(found).toHaveLength(1);
    expect(found[0]?.firstName).toBe('Ada');

    // 3. Create & update real contact, note, reminder, activity, task, journal, gift
    const newContact = await createMonicaContact(
      proxyBaseUrl,
      { firstName: 'Alan', lastName: 'Turing', description: 'Cryptanalyst' },
      proxyFetch,
    );
    expect(newContact.firstName).toBe('Alan');

    const updatedContact = await updateMonicaContact(
      proxyBaseUrl,
      newContact.id,
      { firstName: 'Alan', lastName: 'Turing', description: 'Computer science pioneer' },
      proxyFetch,
    );
    expect(updatedContact.bio).toBe('Computer science pioneer');

    const createdNote = await createMonicaNote(
      proxyBaseUrl,
      { contactId: newContact.id, body: 'Discussed morphogenesis papers' },
      proxyFetch,
    );
    expect(createdNote.body).toContain('morphogenesis');

    const createdRem = await createMonicaReminder(
      proxyBaseUrl,
      {
        contactId: newContact.id,
        title: 'Call Alan about chess engine',
        nextDate: '2026-12-29',
        frequency: 'once',
      },
      proxyFetch,
    );
    expect(createdRem.title).toContain('chess engine');

    const createdAct = await createMonicaActivity(
      proxyBaseUrl,
      {
        contactId: newContact.id,
        summary: 'Afternoon walk in Bletchley',
        date: '2026-12-23',
        type: 'walk',
      },
      proxyFetch,
    );
    expect(createdAct.summary).toContain('Bletchley');

    const createdTask = await createMonicaTask(
      proxyBaseUrl,
      { contactId: newContact.id, title: 'Send logic puzzle book' },
      proxyFetch,
    );
    const doneTask = await updateMonicaTask(proxyBaseUrl, createdTask, true, proxyFetch);
    expect(doneTask.completed).toBe(true);

    const createdJournal = await createMonicaJournalEntry(
      proxyBaseUrl,
      { title: 'December journal', body: 'Great conversations this week.' },
      proxyFetch,
    );
    expect(createdJournal.title).toBe('December journal');

    const createdGift = await createMonicaGift(
      proxyBaseUrl,
      { contactId: newContact.id, title: 'Mechanical chess clock', status: 'idea' },
      proxyFetch,
    );
    expect(createdGift.title).toBe('Mechanical chess clock');

    // 4. Safety Guard: Unconfirmed DELETE is blocked (403)
    const unconfirmedDelete = await proxyFetch(`${proxyBaseUrl}/api/contacts/${newContact.id}`, {
      method: 'DELETE',
    });
    expect(unconfirmedDelete.status).toBe(403);

    // Confirmed DELETE succeeds
    await expect(
      deleteMonicaResource(proxyBaseUrl, 'contacts', newContact.id, proxyFetch),
    ).resolves.toBeUndefined();

    // 5. Safety Guard: Blocked admin/security endpoints
    const blockedAccount = await proxyFetch(`${proxyBaseUrl}/api/account`);
    expect(blockedAccount.status).toBe(403);
    const blockedAudit = await proxyFetch(`${proxyBaseUrl}/api/auditlogs`);
    expect(blockedAudit.status).toBe(403);

    // 6. Security Guards: path traversal, cross-origin header, unallowlisted origin, metadata SSRF
    const traversalResp = await proxyFetch(`${proxyBaseUrl}/api/contacts/..%2faccount`);
    expect(traversalResp.status).toBe(400);

    const crossOriginResp = await handleMonicaProxyRequest(
      new Request(`${proxyBaseUrl}/api/contacts`, {
        headers: { origin: 'https://evil.example' },
      }),
      {
        allowlist,
        getTokenForOrigin: (origin) => store.getTokenForOrigin(origin),
        getBasePathnameForOrigin: (origin) => store.getBasePathnameForOrigin(origin),
        rendererOrigin,
      },
    );
    expect(crossOriginResp.status).toBe(403);

    const unallowlistedUrl = encodeMonicaProxyBaseUrl('http://127.0.0.1:1', rendererOrigin);
    const unallowlistedResp = await proxyFetch(`${unallowlistedUrl}/api/contacts`);
    expect(unallowlistedResp.status).toBe(403);

    expect(() => normalizeMonicaServerUrl('http://169.254.169.254/latest/meta-data')).toThrow(
      /Blocked/i,
    );
    expect(() => normalizeMonicaServerUrl('http://metadata.google.internal')).toThrow(/Blocked/i);

    // Explicit header check for confirmed delete helper
    const confirmDel = await proxyFetch(`${proxyBaseUrl}/api/notes/${createdNote.id}`, {
      method: 'DELETE',
      headers: { [MONICA_CONFIRM_ACTION_HEADER]: MONICA_CONFIRM_DELETE_VALUE },
    });
    expect(confirmDel.status).toBe(200);
  });

  it('MonicaContactsCompanion exposes privacy-minimized live reminders only when connected and fails closed when disconnected', async () => {
    const store = new MonicaConnectionStore(tmpDir, createMockSafeStorage(true));

    // Disconnected -> fails closed with MONICA_NOT_CONNECTED
    await expect(
      queryLiveMonicaUpcomingReminders(store, { daysAhead: 30 }, new Date('2026-12-23T00:00:00Z')),
    ).rejects.toThrow('MONICA_NOT_CONNECTED');

    // Connected -> returns privacy-minimized upcoming reminders (ZERO email/phone/private description!)
    const verified = await verifyMonicaServerConnection(server.baseUrl, server.token);
    store.saveConnection(verified, server.token);

    const payload = await queryLiveMonicaUpcomingReminders(
      store,
      { daysAhead: 30 },
      new Date('2026-12-23T00:00:00Z'),
    );
    expect(payload.serverOrigin).toBe(server.origin);
    expect(payload.reminders).toHaveLength(1);
    expect(payload.reminders[0]?.contactName).toBe('Ada Lovelace');
    expect(payload.reminders[0]?.daysUntil).toBe(5);

    const serialized = JSON.stringify(payload);
    expect(serialized).not.toContain('ada.private@example.invalid');
    expect(serialized).not.toContain('+44-20-5550-1815');
    expect(serialized).not.toContain('Private reminder body');

    // After disconnect -> immediately fails closed again
    store.clearConnection();
    await expect(
      queryLiveMonicaUpcomingReminders(store, { daysAhead: 30 }, new Date('2026-12-23T00:00:00Z')),
    ).rejects.toThrow('MONICA_NOT_CONNECTED');
  });
});
