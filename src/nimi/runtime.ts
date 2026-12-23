import {
  getNimiShell,
  isNimiConnectionRequiredResult,
  NIMI_CONNECTION_REQUIRED_REASON_CODE,
  requireNimiRuntime,
  waitForNimiShell,
  type NimiAppSessionSnapshot,
  type NimiRequireRuntimeBlockedResult,
  type NimiRequireRuntimeOptions,
  type NimiRequireRuntimeResult,
  type NimiShellElement,
} from '@nimiplatform/app-shell';

export { isNimiConnectionRequiredResult, NIMI_CONNECTION_REQUIRED_REASON_CODE };
export type {
  NimiAppSessionSnapshot,
  NimiRequireRuntimeBlockedResult,
  NimiRequireRuntimeOptions,
  NimiRequireRuntimeResult,
};

export type RequireRuntimeFn = (
  options?: NimiRequireRuntimeOptions,
) => Promise<NimiRequireRuntimeResult>;

let customRequireRuntime: RequireRuntimeFn | null = null;
let accountEpoch = 0;
const activeCancelHandlers = new Set<() => void>();

export function getAccountEpoch(): number {
  return accountEpoch;
}

export function advanceAccountEpoch(): number {
  accountEpoch += 1;
  return accountEpoch;
}

export function setRequireRuntimeOverride(fn: RequireRuntimeFn | null): void {
  customRequireRuntime = fn;
}

export async function guardNimiRuntime(
  options: NimiRequireRuntimeOptions,
): Promise<NimiRequireRuntimeResult> {
  const fn = customRequireRuntime ?? requireNimiRuntime;
  return fn(options);
}

export function registerActiveNimiOperation(cancel: () => void): () => void {
  activeCancelHandlers.add(cancel);
  return () => {
    activeCancelHandlers.delete(cancel);
  };
}

export function abortAllActiveNimiOperations(): number {
  const handlers = [...activeCancelHandlers];
  activeCancelHandlers.clear();
  for (const cancel of handlers) {
    try {
      cancel();
    } catch {
      // Best-effort cancellation on disconnect or revocation.
    }
  }
  return handlers.length;
}

export function getActiveNimiOperationCount(): number {
  return activeCancelHandlers.size;
}

export interface PassiveLifecycleObserverOptions {
  readonly onTransientDisconnect?: () => void;
  readonly onAccountReset?: (reason: 'revoked' | 'signed-out' | 'account-switched') => void;
  readonly resolveShell?: () => Promise<NimiShellElement | null>;
}

/**
 * Hard-cut App Shell 0.28.0 lifecycle observer:
 * - Uses ONLY `snapshot.revoked`, `snapshot.view?.viewKey`, `snapshot.view?.scope`, and `snapshot.identity`.
 * - NEVER treats `snapshot.view === null` (with `revoked === false` while signed in) as revocation!
 * - Transient disconnect cancels in-flight AI operations while keeping active CRM session open.
 * - True revocation (`snapshot.revoked === true`), sign-out (`signed-in -> signed-out`), or account switch
 *   (`viewKey` changed) advances monotonic `accountEpoch`, cancels in-flight operations, and calls
 *   `onAccountReset` so Monica immediately wipes all in-memory PII.
 */
export function startPassiveNimiLifecycleObserver(
  options: PassiveLifecycleObserverOptions = {},
): () => void {
  let disposed = false;
  let attachedShell: NimiShellElement | null = null;
  let lastViewKey: string | null = null;
  let lastSignedIn = false;
  let lastHadScope = false;

  const evaluateSnapshot = (snapshot: NimiAppSessionSnapshot | null | undefined): void => {
    if (!snapshot || disposed) return;

    const currentViewKey = snapshot.view?.viewKey ?? null;
    const isSignedIn = snapshot.identity.status === 'signed-in';
    const hasScope = Boolean(snapshot.view?.scope && !snapshot.view.scope.signal.aborted);

    // 1. Explicit revocation -> immediate fail-closed PII wipe
    if (snapshot.revoked) {
      abortAllActiveNimiOperations();
      advanceAccountEpoch();
      lastViewKey = null;
      lastSignedIn = false;
      lastHadScope = false;
      options.onAccountReset?.('revoked');
      return;
    }

    // 2. Explicit sign-out transition -> immediate fail-closed PII wipe
    if (lastSignedIn && !isSignedIn) {
      abortAllActiveNimiOperations();
      advanceAccountEpoch();
      lastViewKey = null;
      lastSignedIn = false;
      lastHadScope = false;
      options.onAccountReset?.('signed-out');
      return;
    }

    // 3. Account/view identity switch -> immediate fail-closed PII wipe
    if (lastViewKey && currentViewKey && currentViewKey !== lastViewKey) {
      abortAllActiveNimiOperations();
      advanceAccountEpoch();
      lastViewKey = currentViewKey;
      lastSignedIn = isSignedIn;
      lastHadScope = hasScope;
      options.onAccountReset?.('account-switched');
      return;
    }

    // 4. Transient disconnect (view === null or scope dropped, revoked === false, NOT signed out)
    if (lastHadScope && !hasScope) {
      abortAllActiveNimiOperations();
      options.onTransientDisconnect?.();
    }

    if (currentViewKey) {
      lastViewKey = currentViewKey;
    }
    if (isSignedIn) {
      lastSignedIn = true;
    }
    lastHadScope = hasScope;
  };

  const handleStateEvent = (event: Event) => {
    const detail = (event as CustomEvent<{ snapshot?: NimiAppSessionSnapshot }>).detail;
    const snapshot = detail?.snapshot ?? attachedShell?.snapshot ?? null;
    evaluateSnapshot(snapshot);
  };

  const attach = (shell: NimiShellElement) => {
    if (disposed) return;
    attachedShell = shell;
    shell.addEventListener('nimi:ready', handleStateEvent);
    shell.addEventListener('nimi:state-change', handleStateEvent);
    evaluateSnapshot(shell.snapshot);
  };

  const immediate = getNimiShell();
  if (immediate) {
    attach(immediate);
  } else {
    const resolver =
      options.resolveShell ??
      (() => waitForNimiShell({ timeoutMs: 3000 }).catch(() => null));
    void resolver().then((shell) => {
      if (!disposed && shell) {
        attach(shell);
      }
    });
  }

  return () => {
    disposed = true;
    if (attachedShell) {
      attachedShell.removeEventListener('nimi:ready', handleStateEvent);
      attachedShell.removeEventListener('nimi:state-change', handleStateEvent);
    }
  };
}
