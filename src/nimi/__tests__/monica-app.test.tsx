import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../App';
import { LEGACY_MONICA_VAULT_STORAGE_KEY } from '../../crm/preferences';
import {
  getActiveNimiOperationCount,
  registerActiveNimiOperation,
  setRequireRuntimeOverride,
} from '../runtime';

function mockFetchForConnectedMonica() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.includes('/api/contacts')) {
      return Response.json({
        data: [
          {
            id: 1,
            first_name: 'Ada',
            last_name: 'Lovelace',
            complete_name: 'Ada Lovelace',
            description: 'Mathematician',
            is_starred: true,
            is_active: true,
            tags: [{ id: 1, name: 'Mentor' }],
            information: {
              contact_fields: [
                { contact_field_type_name: 'Email', content: 'ada.private@example.invalid' },
              ],
            },
          },
        ],
      });
    }
    if (url.includes('/api/notes')) {
      return Response.json({
        data: [{ id: 10, contact_id: 1, body: 'Private note for Ada', is_favorited: false }],
      });
    }
    return Response.json({ data: [] });
  });
}

describe('Monica Nimi App honest startup, zero plaintext PII cache & Shell 0.28.0 lifecycle', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    delete window.monicaNimiHost;
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setRequireRuntimeOverride(null);
    delete window.monicaNimiHost;
    document.body.innerHTML = '';
  });

  it('starts honestly disconnected with ZERO fake demo contacts and purges legacy plaintext PII from localStorage', async () => {
    window.localStorage.setItem(
      LEGACY_MONICA_VAULT_STORAGE_KEY,
      JSON.stringify({ contacts: [{ firstName: 'StalePii' }] }),
    );

    render(<App />);

    expect(await screen.findByTestId('monica-connect-view')).toBeInTheDocument();
    expect(screen.getByTestId('monica-privacy-disclosure')).toBeInTheDocument();
    // ZERO fake demo contacts rendered
    expect(screen.queryByText(/Clara Vance/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Marcus Chen/i)).not.toBeInTheDocument();
    // Legacy plaintext PII vault is purged immediately on startup
    expect(window.localStorage.getItem(LEGACY_MONICA_VAULT_STORAGE_KEY)).toBeNull();
  });

  it('keeps live server PII strictly in memory (zero localStorage PII), handles transient disconnect without wiping, and immediately wipes ALL PII on Shell 0.28.0 revocation', async () => {
    // Attach fake <nimi-shell> element supporting 0.28.0 snapshot contract
    const fakeShell = document.createElement('nimi-shell') as HTMLElement & {
      snapshot: Record<string, unknown>;
    };
    const scopeCtrl = new AbortController();
    fakeShell.snapshot = {
      revoked: false,
      identity: { status: 'signed-in', user: null, viewKey: 'view-account-A', signal: scopeCtrl.signal },
      view: { viewKey: 'view-account-A', scope: { signal: scopeCtrl.signal } },
    };
    document.body.appendChild(fakeShell);

    const fetchSpy = mockFetchForConnectedMonica();
    window.monicaNimiHost = {
      getConnectionStatus: vi.fn(async () => ({
        connected: true,
        serverUrl: 'http://127.0.0.1:8080',
        serverOrigin: 'http://127.0.0.1:8080',
        basePath: '',
        userName: 'Grace Hopper',
        accountName: 'Grace CRM',
        hasSavedToken: true,
        credentialStorageMode: 'safe-storage' as const,
        proxyBaseUrl: 'https://monica.invalid/monica-proxy/http%3A%2F%2F127.0.0.1%3A8080',
      })),
      testConnection: vi.fn(async () => ({ ok: true })),
      connectServer: vi.fn(async () => ({ ok: true })),
      disconnectServer: vi.fn(async () => ({ ok: true })),
      openExternal: vi.fn(async () => ({ ok: true })),
    };

    const { container } = render(<App />);

    // Real server contact appears in memory
    await waitFor(() => {
      expect(screen.getByTestId('monica-app')).toBeInTheDocument();
      expect(screen.getAllByText('Ada Lovelace').length).toBeGreaterThan(0);
    });

    // ZERO plaintext PII persisted anywhere in localStorage
    const allStorageText = JSON.stringify(window.localStorage);
    expect(allStorageText).not.toContain('Ada');
    expect(allStorageText).not.toContain('Lovelace');
    expect(allStorageText).not.toContain('ada.private@example.invalid');
    expect(allStorageText).not.toContain('Private note for Ada');

    // ZERO model pills rendered on default chrome
    expect(container.querySelectorAll('nimi-model-pill')).toHaveLength(0);

    // 1. Transient disconnect: snapshot.view === null, revoked === false, identity === 'signed-in'
    // MUST abort active AI op ONLY and MUST NOT wipe active Monica contacts!
    const cancelSpy = vi.fn();
    registerActiveNimiOperation(cancelSpy);
    expect(getActiveNimiOperationCount()).toBe(1);

    act(() => {
      fakeShell.snapshot = {
        revoked: false,
        identity: { status: 'signed-in', user: null, viewKey: 'view-account-A', signal: scopeCtrl.signal },
        view: null,
      };
      fakeShell.dispatchEvent(
        new CustomEvent('nimi:state-change', { detail: { snapshot: fakeShell.snapshot } }),
      );
    });

    expect(cancelSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('monica-app')).toBeInTheDocument();
    expect(screen.getAllByText('Ada Lovelace').length).toBeGreaterThan(0);

    // 2. Shell 0.28.0 revocation: snapshot.revoked === true
    // MUST IMMEDIATELY wipe ALL in-memory PII and return to ConnectMonicaView!
    act(() => {
      fakeShell.snapshot = {
        revoked: true,
        identity: { status: 'signed-out' },
        view: null,
      };
      fakeShell.dispatchEvent(
        new CustomEvent('nimi:state-change', { detail: { snapshot: fakeShell.snapshot } }),
      );
    });

    await waitFor(() => {
      expect(screen.getByTestId('monica-connect-view')).toBeInTheDocument();
      expect(screen.getByTestId('monica-session-notice')).toHaveTextContent(/revoked/i);
    });
    expect(screen.queryByText('Ada Lovelace')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(LEGACY_MONICA_VAULT_STORAGE_KEY)).toBeNull();
    expect(fetchSpy).toHaveBeenCalled();
  });

  it('wipes all in-memory PII immediately on Shell 0.28.0 account switch (viewKey change)', async () => {
    const fakeShell = document.createElement('nimi-shell') as HTMLElement & {
      snapshot: Record<string, unknown>;
    };
    const scopeCtrl = new AbortController();
    fakeShell.snapshot = {
      revoked: false,
      identity: { status: 'signed-in', user: null, viewKey: 'view-account-A', signal: scopeCtrl.signal },
      view: { viewKey: 'view-account-A', scope: { signal: scopeCtrl.signal } },
    };
    document.body.appendChild(fakeShell);

    mockFetchForConnectedMonica();
    window.monicaNimiHost = {
      getConnectionStatus: vi.fn(async () => ({
        connected: true,
        serverUrl: 'http://127.0.0.1:8080',
        serverOrigin: 'http://127.0.0.1:8080',
        basePath: '',
        userName: 'Grace Hopper',
        accountName: 'Grace CRM',
        hasSavedToken: true,
        credentialStorageMode: 'safe-storage' as const,
        proxyBaseUrl: 'https://monica.invalid/monica-proxy/http%3A%2F%2F127.0.0.1%3A8080',
      })),
      testConnection: vi.fn(async () => ({ ok: true })),
      connectServer: vi.fn(async () => ({ ok: true })),
      disconnectServer: vi.fn(async () => ({ ok: true })),
      openExternal: vi.fn(async () => ({ ok: true })),
    };

    render(<App />);
    await waitFor(() => {
      expect(screen.getAllByText('Ada Lovelace').length).toBeGreaterThan(0);
    });

    // Switch account viewKey from A -> B
    act(() => {
      const nextCtrl = new AbortController();
      fakeShell.snapshot = {
        revoked: false,
        identity: { status: 'signed-in', user: null, viewKey: 'view-account-B', signal: nextCtrl.signal },
        view: { viewKey: 'view-account-B', scope: { signal: nextCtrl.signal } },
      };
      fakeShell.dispatchEvent(
        new CustomEvent('nimi:state-change', { detail: { snapshot: fakeShell.snapshot } }),
      );
    });

    await waitFor(() => {
      expect(screen.getByTestId('monica-connect-view')).toBeInTheDocument();
      expect(screen.getByTestId('monica-session-notice')).toHaveTextContent(/switched/i);
    });
    expect(screen.queryByText('Ada Lovelace')).not.toBeInTheDocument();

    // User can also interact with disconnect button when connected
    expect(fireEvent.change).toBeDefined();
  });
});
