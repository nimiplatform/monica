import React, { useRef, useState } from 'react';
import { Download, RotateCcw, Upload, X } from 'lucide-react';
import { exportVaultJson, parseVaultJson } from '../crm/storage';
import type { MonicaStoreState, ThemePreference, VaultSettings } from '../crm/types';

interface SettingsModalProps {
  state: MonicaStoreState;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<VaultSettings>) => void;
  onImportState: (next: MonicaStoreState) => void;
  onResetStarter: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  state,
  onClose,
  onUpdateSettings,
  onImportState,
  onResetStarter,
}) => {
  const [vaultName, setVaultName] = useState(state.settings.vaultName);
  const [ownerName, setOwnerName] = useState(state.settings.ownerName);
  const [theme, setTheme] = useState<ThemePreference>(state.settings.theme);
  const [currency, setCurrency] = useState(state.settings.defaultCurrency);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      vaultName: vaultName.trim() || 'Personal Vault',
      ownerName: ownerName.trim() || 'Me',
      theme,
      defaultCurrency: currency.trim().toUpperCase() || 'USD',
    });
    setStatusMessage('Vault settings saved.');
  };

  const handleExport = () => {
    const blob = new Blob([exportVaultJson(state)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `monica-vault-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMessage('Exported local JSON backup.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseVaultJson(text);
      onImportState(parsed);
      setStatusMessage(`Imported ${parsed.contacts.length} contacts from backup.`);
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : 'Failed to parse JSON backup.');
    }
    e.target.value = '';
  };

  return (
    <div
      data-testid="settings-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Vault settings and backup"
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-hairline bg-card shadow-xl">
        <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
          <h2 className="text-[16px] font-semibold text-ink">Vault &amp; Local Backup</h2>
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
          <form onSubmit={handleSave} className="space-y-3">
            <label className="block text-xs font-medium text-body">
              Vault name
              <input
                type="text"
                value={vaultName}
                onChange={(e) => setVaultName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-medium text-body">
                Your name (Graph center)
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink"
                />
              </label>
              <label className="block text-xs font-medium text-body">
                Default currency
                <input
                  type="text"
                  maxLength={5}
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-hairline bg-input px-3 py-1.5 text-[13px] text-ink uppercase"
                />
              </label>
            </div>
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
              Save vault preferences
            </button>
          </form>

          <div className="space-y-2 border-t border-hairline pt-4">
            <div className="text-xs font-semibold text-ink">Local data backup</div>
            <p className="text-[11.5px] text-muted">
              All contacts, reminders, gifts, and journal entries live privately in this browser’s
              local storage.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                data-testid="export-vault-btn"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-card px-3 py-1.5 text-xs font-medium text-ink hover:bg-hover cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-card px-3 py-1.5 text-xs font-medium text-ink hover:bg-hover cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                Import JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={(e) => void handleImportFile(e)}
                className="hidden"
              />
            </div>
          </div>

          <div className="border-t border-hairline pt-4">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-danger hover:underline cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset to starter sample vault
              </button>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-lg bg-danger-tint p-2.5 text-xs text-danger">
                <span>Replace local vault with starter sample data?</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="rounded px-2 py-1 text-ink hover:bg-card cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetStarter();
                      setConfirmReset(false);
                      setStatusMessage('Restored starter sample vault.');
                    }}
                    className="rounded bg-danger px-2 py-1 font-medium text-white cursor-pointer"
                  >
                    Confirm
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
