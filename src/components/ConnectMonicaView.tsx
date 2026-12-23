import React, { useState } from 'react';
import { CheckCircle2, KeyRound, Lock, Server, ShieldCheck } from 'lucide-react';
import { MonicaLogo } from './Avatar';

interface ConnectMonicaViewProps {
  readonly initialServerUrl?: string;
  readonly noticeMessage?: string | null;
  readonly onTestConnection: (input: {
    serverUrl: string;
    apiToken: string;
  }) => Promise<{
    readonly ok: boolean;
    readonly userName?: string;
    readonly accountName?: string;
    readonly error?: string;
  }>;
  readonly onConnect: (input: {
    serverUrl: string;
    apiToken: string;
  }) => Promise<{ readonly ok: boolean; readonly error?: string }>;
}

export const ConnectMonicaView: React.FC<ConnectMonicaViewProps> = ({
  initialServerUrl = '',
  noticeMessage,
  onTestConnection,
  onConnect,
}) => {
  const [serverUrl, setServerUrl] = useState(initialServerUrl);
  const [apiToken, setApiToken] = useState('');
  const [busy, setBusy] = useState<'test' | 'connect' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [verifiedSummary, setVerifiedSummary] = useState<string | null>(null);

  const handleTest = async () => {
    setErrorMessage(null);
    setVerifiedSummary(null);
    setBusy('test');
    try {
      const result = await onTestConnection({ serverUrl: serverUrl.trim(), apiToken: apiToken.trim() });
      if (result.ok) {
        setVerifiedSummary(
          `Verified Monica server (${result.userName || 'Authenticated'} · ${result.accountName || serverUrl.trim()}).`,
        );
      } else {
        setErrorMessage(result.error || 'Unable to verify Monica server.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setBusy('connect');
    try {
      const result = await onConnect({ serverUrl: serverUrl.trim(), apiToken: apiToken.trim() });
      if (!result.ok) {
        setErrorMessage(result.error || 'Failed to connect to Monica server.');
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to connect to Monica server.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      data-testid="monica-connect-view"
      className="flex min-h-screen w-full items-center justify-center bg-page px-4 py-10 text-ink"
    >
      <div className="w-full max-w-xl space-y-6 rounded-2xl border border-hairline bg-card p-7 shadow-lg">
        <div className="flex items-start gap-3.5">
          <MonicaLogo className="mt-0.5 h-9 w-9 shrink-0 text-ink" />
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-ink">
              Connect Your Monica Personal CRM Server
            </h1>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">
              Sign in to your real Monica instance (self-hosted or MonicaHQ) using a Personal Access
              Token. No sample or synthetic contacts are loaded.
            </p>
          </div>
        </div>

        {noticeMessage && (
          <div
            data-testid="monica-session-notice"
            role="status"
            className="rounded-xl border border-warning/30 bg-warning-tint px-3.5 py-2.5 text-xs text-warning"
          >
            {noticeMessage}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <label className="block text-xs font-medium text-body">
            <span className="flex items-center gap-1.5">
              <Server className="h-3.5 w-3.5 text-muted" />
              Monica Server URL
            </span>
            <input
              type="url"
              required
              data-testid="monica-server-url-input"
              placeholder="https://app.monicahq.com or http://127.0.0.1:8080"
              value={serverUrl}
              onChange={(e) => setServerUrl(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-hairline bg-input px-3.5 py-2 text-[13.5px] text-ink placeholder:text-muted focus:border-ink/40 focus:outline-none"
            />
          </label>

          <label className="block text-xs font-medium text-body">
            <span className="flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-muted" />
              Personal Access Token (Bearer API Token)
            </span>
            <input
              type="password"
              required
              data-testid="monica-api-token-input"
              placeholder="eyJ0eXAiOiJKV1QiLCJhbGci..."
              value={apiToken}
              onChange={(e) => setApiToken(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-hairline bg-input px-3.5 py-2 font-mono text-[13px] text-ink placeholder:text-muted focus:border-ink/40 focus:outline-none"
            />
            <span className="mt-1 block text-[11px] text-muted">
              Create a token in your Monica web UI under <strong>Settings → API → Create New Token</strong>.
            </span>
          </label>

          {verifiedSummary && (
            <div
              data-testid="monica-test-success"
              className="flex items-center gap-2 rounded-xl bg-success-tint px-3.5 py-2.5 text-xs font-medium text-success"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{verifiedSummary}</span>
            </div>
          )}

          {errorMessage && (
            <div
              data-testid="monica-connect-error"
              role="alert"
              className="rounded-xl border border-danger/30 bg-danger-tint px-3.5 py-2.5 text-xs text-danger"
            >
              {errorMessage}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="monica-test-connection-btn"
              disabled={busy !== null || !serverUrl.trim() || !apiToken.trim()}
              onClick={() => void handleTest()}
              className="rounded-xl border border-hairline bg-card px-4 py-2 text-xs font-medium text-ink hover:bg-hover disabled:opacity-50 cursor-pointer"
            >
              {busy === 'test' ? 'Testing...' : 'Test Connection'}
            </button>
            <button
              type="submit"
              data-testid="monica-connect-submit-btn"
              disabled={busy !== null || !serverUrl.trim() || !apiToken.trim()}
              className="flex-1 rounded-xl bg-action-primary px-4 py-2 text-xs font-semibold text-action-primary-text hover:bg-action-primary-hover disabled:opacity-50 cursor-pointer"
            >
              {busy === 'connect' ? 'Connecting & Syncing...' : 'Connect Monica Server'}
            </button>
          </div>
        </form>

        {/* Strict Privacy & Zero Plaintext PII Cache Disclosure */}
        <div
          data-testid="monica-privacy-disclosure"
          className="space-y-2 rounded-xl border border-hairline bg-sunken/60 p-4 text-[12px] leading-relaxed text-body"
        >
          <div className="flex items-center gap-1.5 font-semibold text-ink">
            <ShieldCheck className="h-4 w-4 text-success" />
            Privacy &amp; Zero Plaintext PII Cache Guarantee
          </div>
          <ul className="list-disc space-y-1 pl-4 text-[11.5px] text-muted">
            <li>
              <strong className="text-body">Encrypted token storage:</strong> Your Bearer token is
              encrypted via OS keychain (<code className="text-[11px]">safeStorage</code>) or held
              only in session memory if encryption is unavailable.
            </li>
            <li>
              <strong className="text-body">Zero plaintext PII on disk:</strong> Contacts, notes,
              reminders, activities, tasks, and journal entries live strictly in memory while
              connected — never written to <code className="text-[11px]">localStorage</code>.
            </li>
            <li>
              <strong className="text-body">Fail-closed wipe:</strong> Disconnecting, signing out,
              revoking Nimi authorization, or switching accounts immediately clears all in-memory
              contact PII.
            </li>
            <li>
              <strong className="text-body">AI Coach privacy:</strong> Optional Nimi AI assistance
              only runs when clicked and excludes contact emails and phone numbers from prompts.
            </li>
          </ul>
          <div className="flex items-center gap-1.5 pt-1 text-[11px] text-muted">
            <Lock className="h-3 w-3" />
            All Monica API traffic is scoped through Electron main-process proxy with explicit
            confirmation required before any destructive delete.
          </div>
        </div>
      </div>
    </div>
  );
};
