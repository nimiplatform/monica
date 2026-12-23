import React, { useState } from 'react';
import { LogOut, RefreshCw, Server, ShieldCheck, X } from 'lucide-react';
import type { ThemePreference, VaultSettings } from '../crm/types';
import type { MonicaHostConnectionStatus } from '../nimi-elements';

interface SettingsModalProps {
  readonly settings: VaultSettings;
  readonly connection: MonicaHostConnectionStatus | null;
  readonly syncing: boolean;
  readonly onClose: () => void;
  readonly onUpdateTheme: (theme: ThemePreference) => void;
  readonly onRefreshServer: () => Promise<void>;
  readonly onDisconnectServer: () => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  connection,
  syncing,
  onClose,
  onUpdateTheme,
  onRefreshServer,
  onDisconnectServer,
}) => {
  const [theme, setTheme] = useState<ThemePreference>(settings.theme);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const handleSaveTheme = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateTheme(theme);
    setStatusMessage('Appearance preference saved (non-PII).');
  };

  return (
    <div
      data-testid="settings-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Monica server connection and privacy settings"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-hairline bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
          <h2 className="text-[16px] font-semibold text-ink">Server &amp; Privacy</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md p-1.5 text-muted hover:bg-hover hover:text-ink cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 px-5 py-4">
          {/* Active server info */}
          <div className="space-y-2 rounded-xl border border-hairline bg-sunken/50 p-3.5 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-ink">
              <Server className="h-3.5 w-3.5 text-success" />
              Connected Monica Server
            </div>
            <div className="space-y-1 text-body">
              <div className="truncate font-mono text-[11.5px]">
                {connection?.serverUrl || 'Not connected'}
              </div>
              {connection?.userName && (
                <div className="text-[11.5px] text-muted">
                  Account: <strong className="text-body">{connection.userName}</strong>
                  {connection.accountName ? ` · ${connection.accountName}` : ''}
                </div>
              )}
              <div className="text-[11px] text-muted">
                Token protection:{' '}
                {connection?.credentialStorageMode === 'safe-storage'
                  ? 'OS keychain (Electron safeStorage)'
                  : connection?.credentialStorageMode === 'session-only'
                    ? 'Session memory only'
                    : 'None'}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1.5">
              <button
                type="button"
                data-testid="settings-refresh-server-btn"
                disabled={syncing}
                onClick={() => {
                  void onRefreshServer().then(() => setStatusMessage('Synced latest CRM data from Monica server.'));
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-card px-3 py-1.5 text-xs font-medium text-ink hover:bg-hover disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Syncing...' : 'Sync from Server'}
              </button>
            </div>
          </div>

          {/* Appearance preference (non-PII) */}
          <form onSubmit={handleSaveTheme} className="space-y-3">
            <label className="block text-xs font-medium text-body">
              Appearance
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as ThemePreference)}
                className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
              >
                <option value="auto">Auto (match system)</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
            <button
              type="submit"
              className="w-full rounded-lg bg-action-primary px-3.5 py-2 text-xs font-medium text-action-primary-text hover:bg-action-primary-hover cursor-pointer"
            >
              Save appearance
            </button>
          </form>

          {/* Privacy guarantee */}
          <div className="space-y-1.5 border-t border-hairline pt-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <ShieldCheck className="h-3.5 w-3.5 text-success" />
              Zero Plaintext PII Cache
            </div>
            <p className="text-[11.5px] leading-relaxed text-muted">
              Contacts, notes, reminders, activities, tasks, and journal entries live only in memory
              during an active session. Disconnecting or revoking Nimi immediately clears all
              in-memory personal data.
            </p>
          </div>

          {/* Disconnect */}
          <div className="border-t border-hairline pt-4">
            {!confirmDisconnect ? (
              <button
                type="button"
                data-testid="settings-disconnect-btn"
                onClick={() => setConfirmDisconnect(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-danger hover:underline cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                Disconnect &amp; wipe in-memory PII
              </button>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-danger-tint p-2.5 text-xs text-danger">
                <span>Clear saved token and wipe all contacts from memory?</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmDisconnect(false)}
                    className="rounded px-2 py-1 text-ink hover:bg-card cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    data-testid="settings-confirm-disconnect-btn"
                    onClick={() => {
                      void onDisconnectServer();
                      onClose();
                    }}
                    className="rounded bg-danger px-2 py-1 font-medium text-white cursor-pointer"
                  >
                    Disconnect
                  </button>
                </div>
              </div>
            )}
          </div>

          {statusMessage && (
            <div className="rounded-lg bg-sunken px-3 py-2 text-xs text-body">{statusMessage}</div>
          )}
        </div>
      </div>
    </div>
  );
};
